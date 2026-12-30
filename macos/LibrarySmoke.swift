import Foundation
import Darwin

// Storage checks use an isolated directory and never touch player saves.
func checkWorldLibrary() throws {
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: directory) }
    let store = SaveStore(directory)
    func check(_ ok: Bool, _ why: String) throws {
        if !ok { throw GameError("World library: " + why) }
    }
    try check(store.available && (try store.slots()).isEmpty, "empty writable library")
    let diagnostics = "foxlight.diagnostics.v1"
    let report = directory.appendingPathComponent("diagnostics-v1.json")
    let rival = SaveStore(directory)
    do {
        let owner = SaveStore(directory)
        try check(owner.readDiagnostics() == "" && !owner.write(diagnostics, "unsafe") &&
                  owner.replaceDiagnostics(expected: "", value: "first"), "create diagnostics")
        try check(!owner.replaceDiagnostics(expected: "", value: "stale") &&
                  owner.replaceDiagnostics(expected: "first", value: "next"), "diagnostics revision")
        try check(rival.readDiagnostics() == nil && !rival.replaceDiagnostics(expected: "next", value: "other") &&
                  rival.write("foxlight.settings.v1", "settings") && owner.readDiagnostics() == "next",
                  "exclusive diagnostics, independent saves")
        withExtendedLifetime(owner) {}
    }
    try check(rival.readDiagnostics() == "next" && !rival.replaceDiagnostics(expected: "next", value: "") &&
              !rival.replaceDiagnostics(expected: "next", value: String(repeating: "я", count: 262145)) &&
              (try rival.slots()).isEmpty, "diagnostics reopen, size and isolation")
    for bytes in [Data(), Data([0xff]), Data(repeating: 65, count: 524289)] {
        try bytes.write(to: report)
        try check(rival.readDiagnostics() == nil && !rival.replaceDiagnostics(expected: "", value: "bad") &&
                  (try Data(contentsOf: report)) == bytes, "protect unreadable diagnostics")
    }
    try FileManager.default.removeItem(at: report)
    let legacy = ["foxlight.valley.v1", "foxlight.world.v2", "foxlight.active",
                  "foxlight.valley.v1.mute", "foxlight.combat.v1"]
    for key in legacy { try check(store.write(key, key), "prepare legacy " + key) }
    try check(store.read("valley") == "foxlight.valley.v1", "legacy valley alias")
    let first = "foxlight.slot." + String(repeating: "a", count: 32)
    let second = "foxlight.slot.0123456789abcdef0123456789abcdef"
    let invalid = ["unknown", "foxlight.slot.", first + "a", String(first.dropLast()),
                   "foxlight.slot." + String(repeating: "A", count: 32),
                   "foxlight.slot." + String(repeating: "g", count: 32),
                   "foxlight.slot.../../valley-v1", "foxlight.slot." + String(repeating: "é", count: 32)]
    for key in invalid {
        try check(!store.write(key, "bad") && !store.write(key, "") &&
                  !store.createSlot(key, "bad") && store.read(key).isEmpty, "reject invalid key")
    }
    try check(!store.createSlot("foxlight.valley.v1", "bad"), "creation rejects legacy keys")
    try check(!store.createSlot(first, "") && (try store.slots()).isEmpty, "reject empty creation")
    try check(store.createSlot(first, "{\"seed\":1}") && store.createSlot(second, "{\"seed\":2}"), "create distinct slots")
    try check(!store.createSlot(first, "replacement") && store.read(first) == "{\"seed\":1}", "collision preserves slot")
    try check(store.write("foxlight.settings.v1", "settings") && store.write("foxlight.last.v1", first), "library metadata")
    let network = FoxNetwork()
    let world = network.call("identity", 0, "")
    let guest = network.call("identity", 0, "")
    let profile = "{\"\(world)\":\"\(guest)\"}"
    try check(world != guest && [world, guest].allSatisfy {
        $0.count == 32 && $0.allSatisfy { $0.isHexDigit && !$0.isUppercase }
    }, "network identities")
    let registry = directory.appendingPathComponent("coop-v1.json")
    try check(store.read("foxlight.coop.v1") == "{}", "missing return keys")
    for bytes in [Data(), Data([0xff, 0xfe])] {
        try bytes.write(to: registry)
        try check(store.read("foxlight.coop.v1").isEmpty && (try Data(contentsOf: registry)) == bytes,
                  "preserve invalid return keys")
    }
    try check(store.write("foxlight.coop.v1", profile), "write return key")
    let reloaded = SaveStore(directory)
    try check(reloaded.read("foxlight.coop.v1") == profile, "reload return key")
    try check((try reloaded.slots()) == [first, second].sorted() && reloaded.read(second) == "{\"seed\":2}", "reload slot list and content")
    try check(reloaded.read("foxlight.settings.v1") == "settings" && reloaded.read("foxlight.last.v1") == first, "reload metadata")
    for key in legacy { try check(reloaded.read(key) == key, "preserve legacy " + key) }
    try check(store.write(first, "updated") && reloaded.read(first) == "updated", "update only selected slot")
    try check(store.replaceWorld(first, expected: "updated", value: "Север") == "saved", "conditional save")
    try check(reloaded.replaceWorld(first, expected: "updated", value: "stale") == "changed" &&
              store.read(first) == "Север", "protect newer world")
    try check(store.replaceWorld(first, expected: "Север", value: "Заря") == "saved", "advance expected version")
    // Swift strings may be canonically equal despite distinct saved bytes.
    let composed = "Мой мир", decomposed = "Мои\u{306} мир"
    try check(composed == decomposed && store.write(first, composed), "prepare canonical spelling")
    let path = directory.appendingPathComponent("slot-" + first.dropFirst("foxlight.slot.".count) + ".json").path
    func inode() throws -> NSNumber? {
        try FileManager.default.attributesOfItem(atPath: path)[.systemFileNumber] as? NSNumber
    }
    let originalFile = try inode()
    try check(originalFile != nil && store.replaceWorld(first, expected: composed, value: composed) == "saved" &&
              (try inode()) == originalFile, "verified identical save keeps file")
    try check(store.replaceWorld(first, expected: "stale", value: "stale") == "changed",
              "unchanged local snapshot still checks disk")
    // Restrict only this disposable slot. Writing file data remains allowed.
    do {
        guard let deny = acl_from_text("!#acl 1\ngroup::everyone::deny:delete\n") else {
            throw GameError("Prepare slot ACL")
        }
        defer { acl_free(UnsafeMutableRawPointer(deny)) }
        guard let empty = acl_init(0) else { throw GameError("Prepare ACL reset") }
        defer {
            acl_set_file(path, ACL_TYPE_EXTENDED, empty)
            acl_free(UnsafeMutableRawPointer(empty))
        }
        try check(acl_set_file(path, ACL_TYPE_EXTENDED, deny) == 0 &&
                  FileManager.default.isWritableFile(atPath: path) &&
                  store.replaceWorld(first, expected: composed, value: composed) == "unavailable",
                  "unchanged snapshot cannot hide a denied replacement")
    }
    for different in [decomposed, "Мой ми", "Мой мир ", "Мой миг"] {
        try check(store.replaceWorld(first, expected: different, value: "wrong") == "changed" &&
                  store.read(first) == composed, "exact bytes required for replacement")
    }
    try check(store.replaceWorld("foxlight.settings.v1", expected: "settings", value: "wrong") == "unavailable",
              "settings are not worlds")
    try check(reloaded.read(second) == "{\"seed\":2}", "other slot unchanged")
    for key in ["foxlight.valley.v1", "foxlight.world.v2", first] {
        let text = store.read(key), marked = "\u{FEFF}" + text
        try check(store.write(key, marked) && store.read(key) == marked &&
                  store.replaceWorld(key, expected: text, value: "wrong") == "changed" &&
                  store.replaceWorld(key, expected: store.read(key), value: text) == "saved" &&
                  store.replaceWorld(key, expected: marked, value: "wrong") == "changed" &&
                  store.read(key) == text, "exact UTF-8 signature " + key)
    }
    try Data([0xef, 0xbb, 0xbf, 0xff]).write(to: URL(fileURLWithPath: path))
    try check(store.read(first).isEmpty, "reject malformed UTF-8 after signature")
    try check(store.write(first, "") && (try store.slots()) == [second], "delete only selected slot")
    try check(store.replaceWorld(first, expected: composed, value: "stale") == "unavailable" &&
              store.read(first).isEmpty, "missing file stays absent")
    let thirdID = String(repeating: "b", count: 32)
    let third = "foxlight.slot." + thirdID
    let fake = directory.appendingPathComponent("slot-" + thirdID + ".json")
    try check(store.createSlot(third, "preview") && (try store.slots()).contains(third), "preview a regular slot")
    try FileManager.default.removeItem(at: fake)
    try FileManager.default.createDirectory(at: fake, withIntermediateDirectories: false)
    try check(store.read(third).isEmpty, "stale slot cannot open a directory")
    try check((try store.slots()) == [second] && !store.createSlot(third, "bad"), "directories are not slots or overwritten")
    try FileManager.default.removeItem(at: fake)
    try FileManager.default.createSymbolicLink(at: fake, withDestinationURL: directory.appendingPathComponent("valley-v1.json"))
    try check(store.read(third).isEmpty &&
              store.replaceWorld(third, expected: "foxlight.valley.v1", value: "bad") == "unavailable",
              "stale slot cannot read or replace a symlink target")
    try check((try store.slots()) == [second] && !store.createSlot(third, "bad") && store.read("valley") == "foxlight.valley.v1", "symlinks are not listed or overwritten by creation")
    for name in ["slot-" + String(repeating: "C", count: 32) + ".json", "slot-" + String(repeating: "d", count: 32) + ".JSON",
                 "slot-" + thirdID.dropLast() + ".json", "slot-" + thirdID + "0.json",
                 "slot-" + String(thirdID.dropLast(2)) + "é.json"] {
        try Data().write(to: directory.appendingPathComponent(String(name)), options: .withoutOverwriting)
    }
    try check((try store.slots()) == [second], "reject malformed filenames on disk")
    try FileManager.default.removeItem(at: fake)
    try check(store.createSlot(third, "new") && (try store.slots()) == [second, third] &&
              store.read(third) == "new", "rescan newly created world")
    let files = try FileManager.default.contentsOfDirectory(atPath: directory.path)
    try check(!files.contains(where: { $0.hasPrefix(".slot-") }), "temporary files cleaned")
    // Preference files are read before any world is selected.
    let setting = "foxlight.settings.v1", config = directory.appendingPathComponent("settings-v1.json")
    try Data([0xef, 0xbb, 0xbf, 0x31]).write(to: config)
    try check(store.read(setting) == "1", "ignore a preference UTF-8 signature")
    try Data([0xef, 0xbb, 0xbf, 0xef, 0xbb, 0xbf, 0x31]).write(to: config)
    try check(store.read(setting) == "\u{FEFF}1", "strip only the first preference signature")
    try check(store.write(setting, "") && store.write(setting, ""), "remove only a preference file")
    try FileManager.default.createSymbolicLink(at: config, withDestinationURL: directory.appendingPathComponent("active.txt"))
    try check(store.read(setting).isEmpty && store.write(setting, "") &&
              store.read("foxlight.active") == "foxlight.active", "preferences cannot follow a link")
    try FileManager.default.createDirectory(at: config, withIntermediateDirectories: false)
    let marker = config.appendingPathComponent("keep")
    try Data([42]).write(to: marker)
    try check(!store.write(setting, "") && (try Data(contentsOf: marker)) == Data([42]),
              "single record deletion cannot remove a folder")
    try FileManager.default.removeItem(at: directory)
    var missing = false
    do { _ = try store.slots() } catch { missing = true }
    try check(missing, "missing directory must not appear empty")
}

func checkExitRequests() throws {
    let check = ExitCheck()
    var attempts = 0, warnings = 0
    func save() -> Bool { attempts += 1; return attempts == 3 }
    func warning() -> ExitCheck.Choice {
        warnings += 1
        if !check.handlesFocusLoss || check.request(save: save, warning: { .discard }) {
            attempts = -100
            return .cancel
        }
        return warnings == 1 ? .cancel : .retry
    }
    guard !check.request(save: save, warning: warning), !check.handlesFocusLoss,
          check.request(save: save, warning: warning), check.approved,
          check.request(save: save, warning: warning), attempts == 3, warnings == 2 else {
        throw GameError("Save failure, cancellation, retry or duplicate quit")
    }
    let discard = ExitCheck()
    guard discard.request(save: { false }, warning: { .discard }), discard.approved else {
        throw GameError("Explicit quit after save failure")
    }
}

// The silent engine always disables the receiver, including in online builds.
func checkDiagnosticsMenu() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = SaveStore(dir)
    let game = try Engine(store: store, silent: true, library: true)
    func expect(_ mode: String) throws {
        _ = try game.frame(100)
        guard game.send("status").forProperty("mode").toString() == mode else {
            throw GameError("Diagnostics expected " + mode)
        }
    }
    func click(_ x: Int, _ y: Int) {
        game.send("pointerDown", 0, x, y, false, false)
        game.send("release", 0, x, y)
    }
    func crashes() throws -> [String:Any] {
        guard let raw = store.readDiagnostics(),
              let saved = try JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String:Any],
              let crashes = saved["crashes"] as? [String:Any],
              let statistics = saved["statistics"] as? [String:Any],
              statistics["since"] as? Int == 0, saved["endpoint"] as? String == ""
        else { throw GameError("Diagnostics settings or isolation") }
        return crashes
    }
    try expect("title")
    game.send("keyDown", "Tab", "", true)
    game.send("keyDown", "Enter")
    try expect("settings")
    click(350, 244)
    try expect("privacy")
    click(120, 158)
    try expect("privacy-confirm")
    guard store.readDiagnostics() == "" else { throw GameError("Diagnostics before consent") }
    click(355, 244)
    try expect("privacy")
    game.send("blur")
    guard try crashes()["current"] is [String:Any] else { throw GameError("Focus loss closed diagnostics") }
    // Simulate transient directory contention at revoke. While this static
    // panel is idle the retry must run without an animation frame or input.
    let fd = open(dir.path, O_RDONLY | O_DIRECTORY | O_CLOEXEC)
    guard fd >= 0 else { throw GameError("Missing test directory") }
    defer { close(fd) }
    guard flock(fd, LOCK_EX | LOCK_NB) == 0 else { throw GameError("Cannot simulate a busy profile") }
    click(120, 158)
    try expect("privacy")
    guard !game.needsTimedFrame, try crashes()["current"] is [String:Any] else {
        throw GameError("Expected pending revocation with idle frame clock")
    }
    flock(fd, LOCK_UN)
    let deadline = Date().addingTimeInterval(5)
    while !game.needsTimedFrame && Date() < deadline {
        RunLoop.main.run(until: Date().addingTimeInterval(0.05))
    }
    let revoked = try crashes()
    guard game.needsTimedFrame, revoked["since"] as? Int == 0, revoked["current"] is NSNull else {
        throw GameError("Idle diagnostics did not retry revocation")
    }
    try expect("privacy")
    click(120, 158)
    try expect("privacy-confirm")
    click(355, 244)
    try expect("privacy")
    game.send("closeDiagnostics")
    let after = try crashes()
    guard after["current"] is NSNull, (after["pending"] as? [Any])?.isEmpty == true else {
        throw GameError("Clean exit recorded as a crash")
    }
}
