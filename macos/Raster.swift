import JavaScriptCore
import ImageIO
import CoreGraphics

// Decode before borrowing JS memory: ImageIO and allocation never run while a
// typed-array pointer is live. Opaque pixels keep the PNG's RGB values exactly.
private func creaturePixels(_ id: String) -> [UInt32]? {
    guard !id.isEmpty, id.utf8.count <= 64,
          id.utf8.first.map({ (97...122).contains($0) }) == true,
          id.utf8.allSatisfy({ (97...122).contains($0) || (48...57).contains($0) || $0 == 45 }),
          let root = Bundle.main.resourceURL else { return nil }
    let url = root.appendingPathComponent("creatures", isDirectory: true)
        .appendingPathComponent(id).appendingPathExtension("png")
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
          image.width == 1152, image.height == 480 else { return nil }
    var bytes = [UInt8](repeating: 0, count: 1152 * 480 * 4)
    let decoded = bytes.withUnsafeMutableBytes { raw -> Bool in
        guard let bitmap = CGContext(data: raw.baseAddress, width: 1152, height: 480,
            bitsPerComponent: 8, bytesPerRow: 1152 * 4, space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return false }
        bitmap.setBlendMode(.copy)
        bitmap.draw(image, in: CGRect(x: 0, y: 0, width: 1152, height: 480))
        return true
    }
    guard decoded else { return nil }
    var pixels = [UInt32](repeating: 0, count: 1152 * 480)
    for i in pixels.indices {
        let offset = i * 4, alpha = bytes[offset + 3]
        guard alpha == 0 || alpha == 255 else { return nil }
        pixels[i] = UInt32(bytes[offset]) | UInt32(bytes[offset + 1]) << 8
            | UInt32(bytes[offset + 2]) << 16 | UInt32(alpha) << 24
    }
    return pixels
}

// Accelerate the large static scenery layers and lighting. Each native call
// borrows only one buffer, with no JS reentry while the pointer is in use.
private func withPixels(_ value: JSValue, _ count: Int, _ body: (UnsafeMutablePointer<UInt32>) -> Void) {
    let context = value.context.jsGlobalContextRef
    let ref = value.jsValueRef
    guard JSValueGetTypedArrayType(context, ref, nil) == kJSTypedArrayTypeUint32Array,
          JSObjectGetTypedArrayByteOffset(context, ref, nil) == 0,
          JSObjectGetTypedArrayByteLength(context, ref, nil) == count * 4,
          let raw = JSObjectGetTypedArrayBytesPtr(context, ref, nil) else { return }
    withExtendedLifetime(value) { body(raw.assumingMemoryBound(to: UInt32.self)) }
}

private struct Plane {
    let pixels: [UInt32]
    let width: Int
    let height: Int
    struct Row {
        let left, right: Int
        let opaque: Bool
    }
    let rows: [Row]

    init(pixels: [UInt32], width: Int, height: Int) {
        self.pixels = pixels
        self.width = width
        self.height = height
        rows = (0..<height).map { row in
            let start = row * width
            var l = 0, r = width
            while l < r && pixels[start + l] >> 24 == 0 { l += 1 }
            while r > l && pixels[start + r - 1] >> 24 == 0 { r -= 1 }
            var i = l
            while i < r && pixels[start + i] >> 24 == 255 { i += 1 }
            return Row(left: l, right: r, opaque: i == r)
        }
    }
}

private func mixColor(_ a: UInt32, _ b: UInt32, _ weight: Double) -> UInt32 {
    var pixel: UInt32 = 0xff000000
    for bit in stride(from: 0, to: 24, by: 8) {
        let v = Double((a >> bit) & 255)
        let w = Double((b >> bit) & 255)
        pixel |= UInt32(v + (w - v) * weight + 0.5) << bit
    }
    return pixel
}

// For byte alpha, round n/255 as (t + (t >> 8)) >> 8 where t = n + 128.
// Each channel stays below 65536 even after rounding, so red and blue
// can share a word. Mask the shifted pair before adding to avoid cross-talk.
private func mixAlpha(_ a: UInt32, _ b: UInt32, _ alpha: UInt32) -> UInt32 {
    let inverse = 255 - alpha
    let mask: UInt32 = 0xff00ff
    let pair = (a & mask) * inverse + (b & mask) * alpha + 0x800080
    let green = ((a >> 8) & 255) * inverse + ((b >> 8) & 255) * alpha + 128
    let rb = ((pair + ((pair >> 8) & mask)) >> 8) & mask
    return 0xff000000 | rb | ((green + (green >> 8)) & 0xff00)
}

// The valley fades into generated terrain in steps of 16/64. Each channel
// needs ten bits for a weighted sum plus rounding. Red and blue fit in
// separate 16-bit lanes, so the two sums never carry into each other.
// With q in 0...4, each lane is bounded by 4 * 255 + 2. The unchecked
// arithmetic below has the same result as checked addition and multiplication.
private func mixQuarters(_ a: UInt32, _ b: UInt32, _ q: UInt32) -> UInt32 {
    let rb: UInt32 = 0xff00ff, green: UInt32 = 0xff00
    let r = 4 - q
    let pair = (a & rb) &* r &+ (b & rb) &* q &+ 0x020002
    let middle = (a & green) &* r &+ (b & green) &* q &+ 0x0200
    return 0xff000000 | ((pair >> 2) & rb) | ((middle >> 2) & green)
}

func installRaster(_ context: JSContext) {
    // Scale through a single reusable buffer. JSCore can relocate the source
    // when borrowing the destination, so their pointers must never overlap.
    var scaled = [UInt32]()
    let resize: @convention(block) (JSValue, Int, Int, JSValue, Int, Int) -> Bool = {
        source, sw, sh, destination, dw, dh in
        guard (1...16384).contains(sw), (1...16384).contains(sh),
              (1...16384).contains(dw), (1...16384).contains(dh),
              dw * dh <= 4_194_304 else { return false }
        let count = dw * dh
        var sampled = false
        withPixels(source, sw * sh) { input in
            if scaled.count < count { scaled = [UInt32](repeating: 0, count: count) }
            let columns = (0..<dw).map { (2 * $0 + 1) * sw / (2 * dw) }
            scaled.withUnsafeMutableBufferPointer { output in
                for y in 0..<dh {
                    let row = (2 * y + 1) * sh / (2 * dh) * sw
                    let start = y * dw
                    for x in 0..<dw { output[start + x] = input[row + columns[x]] }
                }
            }
            sampled = true
        }
        guard sampled else { return false }
        var written = false
        withPixels(destination, count) { output in
            scaled.withUnsafeBufferPointer { output.update(from: $0.baseAddress!, count: count) }
            written = true
        }
        return written
    }
    context.setObject(resize, forKeyedSubscript: "nativeResize" as NSString)
    let creatureSheet: @convention(block) (String, JSValue) -> Bool = { id, dst in
        let ctx = dst.context.jsGlobalContextRef
        guard JSValueGetTypedArrayType(ctx, dst.jsValueRef, nil) == kJSTypedArrayTypeUint32Array,
              JSObjectGetTypedArrayByteLength(ctx, dst.jsValueRef, nil) == 1152 * 480 * 4,
              let pixels = creaturePixels(id) else { return false }
        var copied = false
        withPixels(dst, pixels.count) { ptr in
            pixels.withUnsafeBufferPointer { source in
                ptr.update(from: source.baseAddress!, count: source.count)
            }
            copied = true
        }
        return copied
    }
    context.setObject(creatureSheet, forKeyedSubscript: "nativeCreatureSheet" as NSString)
    var planes = [Plane]()
    let upload: @convention(block) (JSValue, Int, Int) -> Int = { src, w, h in
        guard w > 0, h > 0, w <= 4096, h <= 1024 else { return -1 }
        var id = -1
        withPixels(src, w * h) { ptr in
            id = planes.count
            let pixels = Array(UnsafeBufferPointer(start: ptr, count: w*h))
            planes.append(Plane(pixels: pixels, width: w, height: h))
        }
        return id
    }
    let blit: @convention(block) (JSValue, Int, Int, Int, Int, Int, Bool) -> Void = { dst, width, height, id, x, y, flip in
        guard planes.indices.contains(id) else { return }
        let src = planes[id]
        let x1 = max(0, -x), x2 = min(src.width, width - x)
        let y1 = max(0, -y), y2 = min(src.height, height - y)
        guard x2 > x1, y2 > y1 else { return }
        withPixels(dst, width * height) { ptr in
            for row in y1..<y2 {
                let base = (row + y) * width + x
                let start = row * src.width
                let span = src.rows[row]
                let left = max(x1, flip ? src.width - span.right : span.left)
                let right = min(x2, flip ? src.width - span.left : span.right)
                guard left < right else { continue }
                if span.opaque && !flip {
                    src.pixels.withUnsafeBufferPointer { source in
                        ptr.advanced(by: base + left).update(from: source.baseAddress! + start + left, count: right - left)
                    }
                    continue
                }
                for i in left..<right {
                    let s = src.pixels[start + (flip ? src.width - 1 - i : i)]
                    let a = s >> 24
                    if a == 255 { ptr[base + i] = s }
                    else if a > 0 { ptr[base + i] = mixAlpha(ptr[base + i], s, a) }
                }
            }
        }
    }
    // A 16 x 16 section of an immutable terrain sheet, wrapping at its edges.
    let strata: @convention(block) (JSValue, Int, Int, Int, Int, Int, Int, Int, Double) -> Bool = {
        dst, width, height, id, x, y, u, v, weight in
        guard planes.indices.contains(id), (1...16384).contains(width), (1...16384).contains(height),
              (0...1).contains(weight) else { return false }
        let src = planes[id]
        guard (0..<src.width).contains(u), (0..<src.height).contains(v) else { return false }
        guard x > -16, y > -16, x < width, y < height else { return true }
        let quarters = UInt32(exactly: weight * 4)
        var painted = false
        withPixels(dst, width * height) { ptr in
            let left = max(0,-x), right = min(16,width-x)
            for j in max(0,-y)..<min(16,height-y) {
                let sy = (v+j) % src.height
                let row = sy * src.width
                let base = (j+y)*width+x
                // Normal terrain cells are aligned inside the sheet. Copy only
                // the visible span when it is entirely inside a solid run.
                if weight == 1 && u + right <= src.width {
                    let span = src.rows[sy]
                    if span.opaque && u + left >= span.left && u + right <= span.right {
                        src.pixels.withUnsafeBufferPointer { source in
                            ptr.advanced(by: base + left).update(from: source.baseAddress! + row + u + left, count: right - left)
                        }
                        continue
                    }
                }
                // Aligned quarter blends never wrap inside the visible span.
                if weight != 1, let q = quarters, u + right <= src.width {
                    for i in left..<right {
                        let color = src.pixels[row + u + i]
                        if color != 0 { ptr[base+i] = mixQuarters(ptr[base+i], color, q) }
                    }
                    continue
                }
                for i in left..<right {
                    let color = src.pixels[row + (u+i) % src.width]
                    if color != 0 {
                        if weight == 1 { ptr[base+i] = color }
                        else if let q = quarters { ptr[base+i] = mixQuarters(ptr[base+i], color, q) }
                        else { ptr[base+i] = mixColor(ptr[base+i], color, weight) }
                    }
                }
            }
            painted = true
        }
        return painted
    }
    // PixelFX composite with a transparent background and lightK=1.
    // MIT, Patch and Hugo Duprez (2026), see pixelfx/LICENSE and pixelfx/src/core/fx.js.
    let weatherLight: @convention(block) (JSValue, JSValue) -> Bool = { colors, light in
        let count = 320 * 180
        var glow = [UInt32]()
        withPixels(light, count) { glow = Array(UnsafeBufferPointer(start: $0, count: count)) }
        guard glow.count == count else { return false }
        var painted = false
        withPixels(colors, count) { pixels in
            for i in 0..<count {
                let l = glow[i] & 0xffffff
                if l == 0 { continue }
                let c = pixels[i], alpha = c >> 24
                let r = l & 255, g = (l >> 8) & 255, b = l >> 16
                let next = max(alpha, r, g, b)
                let a = Double(alpha) / 255, opacity = Double(next) / 255
                // Match Uint8ClampedArray, including half-way values.
                func channel(_ color: UInt32, _ amount: UInt32) -> UInt32 {
                    let value = (Double(color & 255) * a + Double(amount)) / opacity
                    return UInt32(min(255, value).rounded(.toNearestOrEven))
                }
                pixels[i] = channel(c, r) | channel(c >> 8, g) << 8
                    | channel(c >> 16, b) << 16 | next << 24
            }
            painted = true
        }
        return painted
    }
    // Copy each JS input before borrowing the output. JSCore may move the
    // underlying memory on any subsequent call into the context.
    let weather: @convention(block) (JSValue, Int, Int, JSValue, JSValue) -> Bool = {
        dst, width, height, source, limits in
        guard (1...16384).contains(width), (1...16384).contains(height) else { return false }
        var frame = [UInt32](), surface = [UInt32]()
        withPixels(source, 320*180) { frame = Array(UnsafeBufferPointer(start: $0, count: 320*180)) }
        withPixels(limits, width) { surface = Array(UnsafeBufferPointer(start: $0, count: width)) }
        guard frame.count == 320*180, surface.count == width else { return false }
        // Sample pixel centres as in drawWeather. Keep the output contiguous
        // and calculate the source row only once per scanline.
        let columns = (0..<width).map { (2 * $0 + 1) * 160 / width }
        // Rows above the highest terrain need no per-pixel clipping.
        let top = min(height, Int(surface.min() ?? 0))
        let bottom = min(height, Int(surface.max() ?? 0))
        var painted = false
        withPixels(dst, width*height) { ptr in
            @inline(__always) func paint(_ i: Int, _ color: UInt32) {
                let alpha = color >> 24
                if alpha == 255 { ptr[i] = color }
                else if alpha > 0 { ptr[i] = mixAlpha(ptr[i], color, alpha) }
            }
            for y in 0..<top {
                let row = (2*y+1)*90/height*320
                for x in 0..<width {
                    paint(y*width+x, frame[row+columns[x]])
                }
            }
            for y in top..<bottom {
                let row = (2*y+1)*90/height*320
                for x in 0..<width where y < surface[x] {
                    paint(y*width+x, frame[row+columns[x]])
                }
            }
            painted = true
        }
        return painted
    }
    let shade: @convention(block) (JSValue, Int, Int, Int, Int, Int, Int, UInt32, Double) -> Void = {
        dst, width, height, x, y, w, h, color, amount in
        let l = max(0,x), r = min(width, x+w), t = max(0,y), b = min(height,y+h)
        guard r > l, b > t, (0...1).contains(amount) else { return }
        withPixels(dst, width * height) { ptr in
            // The tint is constant across the rectangle. For large overlays
            // precompute all 256 possible input levels for each channel.
            if (r-l)*(b-t) >= 2048 {
                withUnsafeTemporaryAllocation(of: UInt32.self, capacity: 256) { table in
                    for i in 0..<256 {
                        table[i] = mixColor(UInt32(i) * 0x010101, color, amount)
                    }
                    for j in t..<b {
                        for i in (j*width+l)..<(j*width+r) {
                            let p = ptr[i]
                            ptr[i] = (table[Int(p & 255)] & 0xff0000ff)
                                | (table[Int((p >> 8) & 255)] & 0xff00)
                                | (table[Int((p >> 16) & 255)] & 0xff0000)
                        }
                    }
                }
                return
            }
            for j in t..<b {
                for i in (j*width+l)..<(j*width+r) { ptr[i] = mixColor(ptr[i], color, amount) }
            }
        }
    }
    let light: @convention(block) (JSValue, Int, Int, Int, Int, Int, UInt32, Double) -> Void = {
        dst, width, height, x, y, radius, color, strength in
        let l = max(0,x-radius), r = min(width-1,x+radius)
        let t = max(0,y-radius), b = min(height-1,y+radius)
        guard r >= l, b >= t, radius > 0, strength >= 0 else { return }
        let red = Double(color & 255) * strength, green = Double((color >> 8) & 255) * strength
        let blue = Double((color >> 16) & 255) * strength
        let square = Double(radius*radius)
        withPixels(dst, width * height) { ptr in
            for j in t...b {
                for i in l...r {
                    let v = 1 - Double((i-x)*(i-x)+(j-y)*(j-y)) / square
                    if v <= 0 { continue }
                    let f = v*v*v, idx = j*width+i, p = ptr[idx]
                    let rr = UInt32(min(255,Double(p & 255)+f*red))
                    let gg = UInt32(min(255,Double((p >> 8) & 255)+f*green))
                    let bb = UInt32(min(255,Double((p >> 16) & 255)+f*blue))
                    ptr[idx] = 0xff000000 | rr | (gg << 8) | (bb << 16)
                }
            }
        }
    }
    context.setObject(upload, forKeyedSubscript: "nativeUpload" as NSString)
    context.setObject(strata, forKeyedSubscript: "nativeStrata" as NSString)
    context.setObject(weatherLight, forKeyedSubscript: "nativeWeatherLight" as NSString)
    context.setObject(weather, forKeyedSubscript: "nativeWeather" as NSString)
    context.setObject(blit, forKeyedSubscript: "nativeBlit" as NSString)
    context.setObject(light, forKeyedSubscript: "nativeLight" as NSString)
    context.setObject(shade, forKeyedSubscript: "nativeShade" as NSString)
}
