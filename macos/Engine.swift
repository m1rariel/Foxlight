import AppKit
import JavaScriptCore

final class SaveStore {
    let directory: URL
    let available: Bool

    init(_ directory: URL) {
        self.directory = directory
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            available = FileManager.default.isWritableFile(atPath: directory.path)
        } catch { available = false }
    }

    private func url(_ key: String) -> URL {
        let name: String
        switch key {
        case "foxlight.world.v2": name = "world-v2.json"
        case "foxlight.active": name = "active.txt"
        case "foxlight.valley.v1.mute": name = "mute.txt"
        case "foxlight.combat.v1": name = "combat-v1.json"
        default: name = "valley-v1.json"
        }
        return directory.appendingPathComponent(name)
    }

    func read(_ key: String) -> String {
        (try? String(contentsOf: url(key), encoding: .utf8)) ?? ""
    }

    func write(_ key: String, _ value: String) -> Bool {
        let file = url(key)
        do {
            if value.isEmpty {
                if FileManager.default.fileExists(atPath: file.path) {
                    try FileManager.default.removeItem(at: file)
                }
            } else {
                try value.write(to: file, atomically: true, encoding: .utf8)
            }
            return true
        } catch {
            NSLog("Foxlight: %@", error.localizedDescription)
            return false
        }
    }
}

final class Music {
    private var clips: [String: NSSound] = [:]
    private var track = "music"
    private var enabled = false
    private let silent: Bool

    init(silent: Bool) throws {
        self.silent = silent
        let paths = Bundle.main.urls(forResourcesWithExtension: "wav", subdirectory: nil) ?? []
        for url in paths {
            guard let sound = NSSound(contentsOf: url, byReference: false) else {
                throw GameError("Не удалось прочитать " + url.lastPathComponent)
            }
            clips[url.deletingPathExtension().lastPathComponent] = sound
        }
        guard clips["music"] != nil else { throw GameError("Нет музыкальной дорожки") }
        for (name, clip) in clips where name == "music" || name.hasPrefix("boss_") { clip.loops = true }
    }

    func enable(_ on: Bool) {
        guard on != enabled else { return }
        enabled = on
        if silent { return }
        if on {
            if clips[track]?.resume() != true { clips[track]?.play() }
        } else {
            clips[track]?.pause()
            for (name, clip) in clips where name != track { clip.stop() }
        }
    }

    func play(_ id: String) {
        guard let clip = clips[id] else { return }
        if id == "music" || id.hasPrefix("boss_") {
            guard track != id else { return }
            clips[track]?.stop()
            track = id
            if enabled && !silent { clip.play() }
            return
        }
        guard enabled, !silent else { return }
        if clip.isPlaying { clip.stop() }
        clip.play()
    }
}

struct GameError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

final class Engine {
    static let width = 512, height = 288
    private let context = JSContext()!
    private var session: JSValue!
    private let color = CGColorSpace(name: CGColorSpace.sRGB)!
    var toggle: () -> Void = {}

    init(store: SaveStore, silent: Bool = false) throws {
        let music = try Music(silent: silent)
        installRaster(context)
        let ready: @convention(block) () -> Bool = { store.available }
        let read: @convention(block) (String) -> String = { store.read($0) }
        let write: @convention(block) (String, String) -> Bool = { store.write($0, $1) }
        let play: @convention(block) (String) -> Void = { music.play($0) }
        let audio: @convention(block) (Bool) -> Void = { music.enable($0) }
        let fullscreen: @convention(block) () -> Void = { [weak self] in self?.toggle() }
        for (key, fn) in ["nativeReady":ready as Any, "nativeRead":read as Any, "nativeWrite":write as Any,
                          "nativePlay":play as Any, "nativeAudio":audio as Any, "nativeFullscreen":fullscreen as Any] {
            context.setObject(fn, forKeyedSubscript: key as NSString)
        }
        guard let url = Bundle.main.url(forResource: "valley", withExtension: "js") else {
            throw GameError("Не найден игровой модуль")
        }
        context.evaluateScript(try String(contentsOf: url, encoding: .utf8), withSourceURL: url)
        if let error = context.exception { throw GameError(error.toString()) }
        session = context.objectForKeyedSubscript("foxlight")
        guard !session.isUndefined else { throw GameError("Не удалось создать мир") }
    }

    @discardableResult
    func send(_ method: String, _ args: Any...) -> JSValue {
        session.invokeMethod(method, withArguments: args)
    }

    func frame(_ ms: Double, width: Int = Engine.width, height: Int = Engine.height) throws -> CGImage {
        let pixels = send("frame", ms, width, height)
        if let error = context.exception { throw GameError(error.toString()) }
        let count = width * height * 4
        // JSCore only guarantees the pointer until the next JSCore API call.
        // Copy straight into immutable data retained by Core Graphics.
        let data = withExtendedLifetime(pixels) { () -> Data? in
            guard JSObjectGetTypedArrayByteLength(context.jsGlobalContextRef, pixels.jsValueRef, nil) == count,
                  let bytes = JSObjectGetTypedArrayBytesPtr(context.jsGlobalContextRef, pixels.jsValueRef, nil)
            else { return nil }
            return Data(bytes: bytes, count: count)
        }
        guard let data, let provider = CGDataProvider(data: data as CFData),
              let image = CGImage(width: width, height: height, bitsPerComponent: 8,
                bitsPerPixel: 32, bytesPerRow: width * 4, space: color,
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
        else { throw GameError("Невозможно вывести игровой кадр") }
        return image
    }
}
