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

func installRaster(_ context: JSContext) {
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
    let blit: @convention(block) (JSValue, Int, Int, Int, Int, Int) -> Void = { dst, width, height, id, x, y in
        guard planes.indices.contains(id) else { return }
        let src = planes[id]
        let x1 = max(0, -x), x2 = min(src.width, width - x)
        let y1 = max(0, -y), y2 = min(src.height, height - y)
        guard x2 > x1, y2 > y1 else { return }
        withPixels(dst, width * height) { ptr in
            for row in y1..<y2 {
                let base = (row + y) * width + x
                for i in x1..<x2 {
                    let s = src.pixels[row * src.width + i]
                    let a = s >> 24
                    if a == 255 { ptr[base + i] = s }
                    else if a > 0 { ptr[base + i] = mixColor(ptr[base + i], s, Double(a) / 255) }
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
        var painted = false
        withPixels(dst, width * height) { ptr in
            for j in max(0,-y)..<min(16,height-y) {
                let row = (v+j) % src.height * src.width
                let base = (j+y)*width+x
                for i in max(0,-x)..<min(16,width-x) {
                    let color = src.pixels[row + (u+i) % src.width]
                    if color != 0 {
                        ptr[base+i] = weight == 1 ? color : mixColor(ptr[base+i], color, weight)
                    }
                }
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
        var painted = false
        withPixels(dst, width*height) { ptr in
            for x in 0..<width {
                let sx = (2*x+1)*160/width
                for y in 0..<min(height,Int(surface[x])) {
                    let color = frame[(2*y+1)*90/height*320+sx]
                    let alpha = color >> 24
                    if alpha == 0 { continue }
                    let i = y*width+x
                    ptr[i] = alpha == 255 ? color : mixColor(ptr[i], color, Double(alpha)/255)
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
    context.setObject(weather, forKeyedSubscript: "nativeWeather" as NSString)
    context.setObject(blit, forKeyedSubscript: "nativeBlit" as NSString)
    context.setObject(light, forKeyedSubscript: "nativeLight" as NSString)
    context.setObject(shade, forKeyedSubscript: "nativeShade" as NSString)
}
