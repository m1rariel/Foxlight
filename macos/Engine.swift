import AppKit
import JavaScriptCore
import Darwin

final class SaveStore {
    private let diagnosticsKey = "foxlight.diagnostics.v1"
    private let diagnosticsLimit = 512 * 1024
    private var diagnosticsLock: Int32 = -1
    let directory: URL
    var available: Bool {
        var folder: ObjCBool = false
        return FileManager.default.fileExists(atPath: directory.path, isDirectory: &folder)
            && folder.boolValue && FileManager.default.isWritableFile(atPath: directory.path)
    }

    init(_ directory: URL) {
        self.directory = directory
        // Availability can change without restarting the application.
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    }

    deinit {
        if diagnosticsLock >= 0 { close(diagnosticsLock) }
    }

    // A second game may still play and save worlds, but it must not interpret
    // the first game's active session as an interrupted one.
    private func ownDiagnostics() -> Bool {
        let path = directory.appendingPathComponent(".diagnostics.lock").path
        if diagnosticsLock < 0 {
            let fd = open(path, O_RDWR | O_CREAT | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC, 0o600)
            guard fd >= 0 else { return false }
            guard flock(fd, LOCK_EX | LOCK_NB) == 0 else { close(fd); return false }
            diagnosticsLock = fd
        }
        var held = stat(), current = stat()
        return fstat(diagnosticsLock, &held) == 0 && lstat(path, &current) == 0 &&
            (held.st_mode & S_IFMT) == S_IFREG && held.st_dev == current.st_dev && held.st_ino == current.st_ino
    }

    private func slotID(_ key: String) -> String? {
        let prefix = "foxlight.slot."
        guard key.hasPrefix(prefix) else { return nil }
        let id = String(key.dropFirst(prefix.count))
        guard id.utf8.count == 32, id.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }) else { return nil }
        return id
    }

    private func url(_ key: String) -> URL? {
        let name: String
        switch key {
        case "foxlight.world.v2": name = "world-v2.json"
        case "foxlight.active": name = "active.txt"
        case "foxlight.valley.v1.mute": name = "mute.txt"
        case "foxlight.combat.v1": name = "combat-v1.json"
        case "foxlight.valley.v1", "valley": name = "valley-v1.json"
        case "foxlight.settings.v1": name = "settings-v1.json"
        case "foxlight.coop.v1": name = "coop-v1.json"
        case diagnosticsKey: name = "diagnostics-v1.json"
        case "foxlight.last.v1": name = "last-v1.txt"
        default:
            guard let id = slotID(key) else { return nil }
            name = "slot-" + id + ".json"
        }
        return directory.appendingPathComponent(name)
    }

    // The catalog can go stale. Inspect the opened file, without following
    // a replacement symlink or waiting for a writer on a named pipe.
    private func regularFileData(_ file: URL, limit: Int? = nil) -> Data? {
        let fd = open(file.path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { return nil }
        defer { close(fd) }
        var info = stat()
        guard fstat(fd, &info) == 0, (info.st_mode & S_IFMT) == S_IFREG else { return nil }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: false)
        do {
            if let limit {
                guard info.st_size > 0, info.st_size <= limit,
                      let data = try handle.read(upToCount: limit + 1), data.count == info.st_size else { return nil }
                return data
            }
            return try handle.readToEnd() ?? Data()
        }
        catch { return nil }
    }

    // Missing is the only case in which a new consent file may be created.
    func readDiagnostics() -> String? {
        guard let file = url(diagnosticsKey) else { return nil }
        var info = stat()
        if lstat(file.path, &info) != 0 { return errno == ENOENT ? "" : nil }
        guard ownDiagnostics(), let data = regularFileData(file, limit: diagnosticsLimit),
              let text = String(data: data, encoding: .utf8), Data(text.utf8) == data else { return nil }
        return text
    }

    func replaceDiagnostics(expected: String, value: String) -> Bool {
        guard !value.isEmpty, value.utf8.count <= diagnosticsLimit, expected.utf8.count <= diagnosticsLimit,
              let file = url(diagnosticsKey), ownDiagnostics() else { return false }
        let fd = open(directory.path, O_RDONLY | O_DIRECTORY | O_CLOEXEC)
        guard fd >= 0 else { return false }
        defer { close(fd) }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0, let current = readDiagnostics(),
              current.utf8.elementsEqual(expected.utf8) else { return false }
        do {
            try Data(value.utf8).write(to: file, options: .atomic)
            return true
        } catch { return false }
    }

    func read(_ key: String) -> String {
        if key == diagnosticsKey { return readDiagnostics() ?? "" }
        guard let file = url(key) else { return "" }
        // Only a missing registry may be initialized. Empty or unreadable
        // files must fail JSON parsing so existing characters remain recoverable.
        if key == "foxlight.coop.v1" {
            var info = stat()
            if lstat(file.path, &info) != 0 && errno == ENOENT { return "{}" }
        }
        guard let data = regularFileData(file) else { return "" }
        // The world revision must round-trip byte for byte. Foundation's
        // String(contentsOf:) consumes a leading UTF-8 signature.
        if key == "foxlight.world.v2" || key == "foxlight.valley.v1" || key == "valley" || slotID(key) != nil {
            guard let text = String(data: data, encoding: .utf8) else { return "" }
            if data.starts(with: [0xef, 0xbb, 0xbf]), text.utf8.count == data.count - 3 {
                return "\u{FEFF}" + text
            }
            return text
        }
        // Like String(contentsOf:), Foundation consumes one UTF-8 signature.
        return String(data: data, encoding: .utf8) ?? ""
    }

    func write(_ key: String, _ value: String) -> Bool {
        guard key != diagnosticsKey, let file = url(key) else { return false }
        do {
            if value.isEmpty {
                // Never remove a directory tree in place of a single record.
                return unlink(file.path) == 0 || errno == ENOENT
            } else {
                try value.write(to: file, atomically: true, encoding: .utf8)
            }
            return true
        } catch {
            NSLog("Foxlight: %@", error.localizedDescription)
            return false
        }
    }

    // Atomic replacement alone cannot prevent an older game window from
    // overwriting a newer save. Lock the directory, whose inode survives a rename.
    func replaceWorld(_ key: String, expected: String, value: String) -> String {
        guard slotID(key) != nil || key == "foxlight.world.v2" || key == "foxlight.valley.v1",
              let file = url(key), !expected.isEmpty, !value.isEmpty else { return "unavailable" }
        let fd = open(directory.path, O_RDONLY | O_DIRECTORY | O_CLOEXEC)
        guard fd >= 0 else { return "unavailable" }
        defer { close(fd) }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0,
              let current = regularFileData(file) else { return "unavailable" }
        guard current == Data(expected.utf8) else { return "changed" }
        let next = Data(value.utf8)
        // Pause, focus loss and quit can all save the same frame. Still
        // check access and the on-disk revision on every exit attempt.
        if current == next {
            // A file ACL may allow writing its contents but deny replacement.
            guard available, FileManager.default.isWritableFile(atPath: file.path),
                  access(file.path, _DELETE_OK) == 0 else { return "unavailable" }
            return "saved"
        }
        do {
            try next.write(to: file, options: .atomic)
            return "saved"
        } catch {
            NSLog("Foxlight: %@", error.localizedDescription)
            return "unavailable"
        }
    }

    func slots() throws -> [String] {
        guard let stream = opendir(directory.path) else {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
        defer { closedir(stream) }
        let filenameLength = 5 + 32 + 5 // slot-<id>.json
        var keys: [String] = []
        while true {
            errno = 0
            guard let entry = readdir(stream) else {
                if errno != 0 { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
                break
            }
            guard entry.pointee.d_namlen == filenameLength else { continue }
            let type = Int32(entry.pointee.d_type)
            guard type == DT_REG || type == DT_UNKNOWN else { continue }
            // Copy the null-terminated name before readdir reuses its buffer.
            let name = withUnsafePointer(to: &entry.pointee.d_name.0) { String(cString: $0) }
            guard name.hasPrefix("slot-"), name.hasSuffix(".json") else { continue }
            let key = "foxlight.slot." + name.dropFirst(5).dropLast(5)
            guard slotID(key) != nil else { continue }
            // Some filesystems omit the type. Resolve it relative to the open
            // directory without following links.
            if type == DT_UNKNOWN {
                var info = stat()
                guard fstatat(dirfd(stream), name, &info, AT_SYMLINK_NOFOLLOW) == 0,
                      (info.st_mode & S_IFMT) == S_IFREG else { continue }
            }
            keys.append(key)
        }
        return keys.sorted()
    }

    func createSlot(_ key: String, _ value: String) -> Bool {
        guard slotID(key) != nil, let file = url(key), !value.isEmpty else { return false }
        let temporary = directory.appendingPathComponent(".slot-" + UUID().uuidString + ".tmp")
        defer { try? FileManager.default.removeItem(at: temporary) }
        do {
            // Publish a complete file with an exclusive hard link: collisions never replace a world.
            try Data(value.utf8).write(to: temporary, options: .withoutOverwriting)
            return temporary.path.withCString { source in
                file.path.withCString { destination in Darwin.link(source, destination) == 0 }
            }
        } catch { return false }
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
    private let network = FoxNetwork()
    var networkActive: Bool { network.active }
    private var session: JSValue!
    private var diagnosticsWake: Timer?
    private let color = CGColorSpace(name: CGColorSpace.sRGB)!
    var toggle: () -> Void = {}
    var onFrameDemandChange: ((Bool) -> Void)?
    private(set) var needsTimedFrame = true {
        didSet {
            if oldValue != needsTimedFrame { onFrameDemandChange?(needsTimedFrame) }
        }
    }

    init(store: SaveStore, silent: Bool = false, library: Bool = false) throws {
        let music = try Music(silent: silent)
        installRaster(context)
        let net: @convention(block) (String, Int, String) -> String = { [network] in network.call($0, $1, $2) }
        context.setObject(net, forKeyedSubscript: "foxNet" as NSString)
        let ready: @convention(block) () -> Bool = { store.available }
        let read: @convention(block) (String) -> String = { store.read($0) }
        let write: @convention(block) (String, String) -> Bool = { store.write($0, $1) }
        let slots: @convention(block) () -> [String]? = { try? store.slots() }
        let createSlot: @convention(block) (String, String) -> Bool = { store.createSlot($0, $1) }
        let replaceWorld: @convention(block) (String, String, String) -> String = {
            store.replaceWorld($0, expected: $1, value: $2)
        }
        context.setObject(replaceWorld, forKeyedSubscript: "nativeReplaceWorld" as NSString)
        context.setObject(library, forKeyedSubscript: "nativeLibrary" as NSString)
        if library {
            DiagnosticsTransport(offline: silent).install(context, store: store)
            let wake: @convention(block) (Double) -> Void = { [weak self] in self?.scheduleDiagnostics($0) }
            context.setObject(wake, forKeyedSubscript: "nativeDiagnosticsWake" as NSString)
        }
        let play: @convention(block) (String) -> Void = { music.play($0) }
        let audio: @convention(block) (Bool) -> Void = { music.enable($0) }
        let fullscreen: @convention(block) () -> Void = { [weak self] in self?.toggle() }
        for (key, fn) in ["nativeReady":ready as Any, "nativeRead":read as Any, "nativeWrite":write as Any,
                          "nativeSlots":slots as Any, "nativeCreateSlot":createSlot as Any,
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

    deinit { diagnosticsWake?.invalidate() }

    // Service retries and expiry even while the frame clock is asleep.
    private func scheduleDiagnostics(_ milliseconds: Double) {
        diagnosticsWake?.invalidate()
        diagnosticsWake = nil
        guard milliseconds.isFinite, milliseconds > 0 else { return }
        let timer = Timer(timeInterval: min(milliseconds, 3_600_000) / 1000, repeats: false) { [weak self] _ in
            guard let self else { return }
            self.diagnosticsWake = nil
            if self.session?.invokeMethod("serviceDiagnostics", withArguments: [])?.toBool() == true {
                self.needsTimedFrame = true
            }
        }
        diagnosticsWake = timer
        RunLoop.main.add(timer, forMode: .common)
    }

    @discardableResult
    func send(_ method: String, _ args: Any...) -> JSValue {
        let result = session.invokeMethod(method, withArguments: args)!
        switch method {
        case "frame", "status", "checkCreatures", "commandEnabled":
            break
        case "keyDown", "release", "wheel":
            // An ignored menu event must not cancel an earlier pending frame.
            if !result.isNull { needsTimedFrame = true }
        default:
            needsTimedFrame = true
        }
        return result
    }

    @discardableResult
    func movePointer(_ point: CGPoint) -> Bool {
        let x = Double(point.x), y = Double(point.y)
        // Keep a pending redraw, including keyboard input before the next timer tick.
        if needsTimedFrame || !session.hasProperty("movePointer") {
            return !send("point", x, y).isUndefined
        }
        let result = session.invokeMethod("movePointer", withArguments: [x, y])!
        needsTimedFrame = result.forProperty("redraw").toBool()
        return result.forProperty("hit").toBool()
    }

    func frame(_ ms: Double, width: Int = Engine.width, height: Int = Engine.height) throws -> CGImage {
        let pixels = send("frame", ms, width, height)
        if let error = context.exception { throw GameError(error.toString()) }
        let count = width * height * 4
        // JSCore only guarantees the pointer until the next JSCore API call.
        // Copy straight into immutable data retained by Core Graphics.
        let data = withExtendedLifetime(pixels) { () -> CFData? in
            guard JSObjectGetTypedArrayByteLength(context.jsGlobalContextRef, pixels.jsValueRef, nil) == count,
                  let bytes = JSObjectGetTypedArrayBytesPtr(context.jsGlobalContextRef, pixels.jsValueRef, nil)
            else { return nil }
            return CFDataCreate(nil, bytes.assumingMemoryBound(to: UInt8.self), count)
        }
        guard let data, let provider = CGDataProvider(data: data),
              let image = CGImage(width: width, height: height, bitsPerComponent: 8,
                bitsPerPixel: 32, bytesPerRow: width * 4, space: color,
                bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue),
                provider: provider, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
        else {
            if session.hasProperty("reportFailure") { send("reportFailure", "render") }
            throw GameError("Невозможно вывести игровой кадр")
        }
        // Simulation can open the tailor or finish a transfer during this frame.
        needsTimedFrame = session.invokeMethod("needsTimedFrame", withArguments: [])?.toBool() ?? true
        if let error = context.exception { throw GameError(error.toString()) }
        return image
    }
}
