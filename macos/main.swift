import AppKit
import QuartzCore

final class GameView: NSView {
    let engine: Engine
    var onFrameError: (Error) -> Void = { _ in }
    private var lastViewport: GameViewport?
    private var failed = false
    private var tracking: NSTrackingArea?
    private var scroll = 0.0
    static let keys: [UInt16: String] = [
        97:"F6", 98:"F7", 100:"F8",
        27:"Minus", 24:"Equal", 43:"Comma",
        33:"BracketLeft", 30:"BracketRight",
        6:"KeyZ", 9:"KeyV", 34:"KeyI", 37:"KeyL", 16:"KeyY", 17:"KeyT", 32:"KeyU", 31:"KeyO",
        0:"KeyA", 2:"KeyD", 1:"KeyS", 13:"KeyW", 14:"KeyE", 38:"KeyJ", 7:"KeyX", 5:"KeyG",
        45:"KeyN", 11:"KeyB", 48:"Tab", 8:"KeyC", 40:"KeyK", 15:"KeyR",
        12:"KeyQ", 46:"KeyM", 3:"KeyF", 35:"KeyP", 4:"KeyH", 44:"Slash",
        123:"ArrowLeft", 124:"ArrowRight", 125:"ArrowDown", 126:"ArrowUp", 49:"Space",
        53:"Escape", 36:"Enter", 18:"Digit1", 19:"Digit2", 20:"Digit3", 21:"Digit4", 23:"Digit5",
        22:"Digit6", 26:"Digit7", 28:"Digit8", 25:"Digit9", 29:"Digit0", 51:"Backspace",
        // Extended Mac keyboard. Keypad 8 and 9 follow the gap at code 90.
        76:"Enter", 82:"Digit0", 83:"Digit1", 84:"Digit2", 85:"Digit3", 86:"Digit4",
        87:"Digit5", 88:"Digit6", 89:"Digit7", 91:"Digit8", 92:"Digit9"
    ]
    init(_ game: Engine) {
        engine = game
        super.init(frame: NSRect(x: 0, y: 0, width: 1024, height: 576))
        wantsLayer = true
    }
    required init?(coder: NSCoder) { fatalError() }
    override var acceptsFirstResponder: Bool { true }
    override var isOpaque: Bool { true }
    private func viewportForInput() -> GameViewport? {
        guard let viewport = GameViewport(bounds) else { return nil }
        if viewport != lastViewport {
            needsDisplay = true
            displayIfNeeded()
        }
        return viewport
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let ctx = NSGraphicsContext.current?.cgContext,
              let viewport = GameViewport(bounds), !failed else { return }
        if viewport != lastViewport, let window {
            let local = convert(window.mouseLocationOutsideOfEventStream, from: nil)
            let pointer = viewport.position(local)
            if window.isKeyWindow && bounds.contains(local) {
                engine.send("point", Double(pointer.x), Double(pointer.y), true)
            } else {
                engine.send("point", -1, -1, true)
            }
        }
        do {
            let image = try engine.frame(CACurrentMediaTime() * 1000, width: viewport.width, height: viewport.height)
            ctx.saveGState()
            ctx.clip(to: bounds)
            ctx.interpolationQuality = .none
            ctx.draw(image, in: viewport.imageRect)
            ctx.restoreGState()
            lastViewport = viewport
        } catch {
            failed = true
            DispatchQueue.main.async { [weak self] in self?.onFrameError(error) }
        }
    }
    override func flagsChanged(with e: NSEvent) {
        if e.keyCode == 58 || e.keyCode == 61 {
            engine.send(e.modifierFlags.contains(.option) ? "keyDown" : "release", "AltLeft")
            return
        }
        guard e.keyCode == 56 || e.keyCode == 60 else { return }
        // AppKit reports the combined state of both Shift keys.
        engine.send(e.modifierFlags.contains(.shift) ? "keyDown" : "release", "ShiftLeft")
    }
    static func needsAim(_ key: String, modifiers: NSEvent.ModifierFlags) -> Bool {
        if key == "KeyK" && modifiers.contains(.shift) { return false }
        return ["KeyK","KeyI","KeyZ","KeyV","KeyT","BracketLeft","BracketRight"].contains(key)
    }
    static func allowsRepeat(_ key: String, in engine: Engine) -> Bool {
        key == "Backspace" && engine.send("commandEnabled", key).toBool()
    }
    override func keyDown(with e: NSEvent) {
        guard e.modifierFlags.intersection([.command, .control]).isEmpty else { return }
        let key = Self.keys[e.keyCode] ?? "Text"
        guard !e.isARepeat || Self.allowsRepeat(key, in: engine) else { return }
        if Self.needsAim(key, modifiers: e.modifierFlags), engine.send("status").forProperty("mode").toString() == "play" {
            guard let viewport = viewportForInput(), let window else { return }
            let local = convert(window.mouseLocationOutsideOfEventStream, from: nil)
            guard bounds.contains(local) else { return }
            let aim = viewport.position(local)
            engine.send("point", Double(aim.x), Double(aim.y))
        }
        engine.send("keyDown", key, e.characters ?? "", e.modifierFlags.contains(.shift))
    }
    override func keyUp(with e: NSEvent) {
        if let key = Self.keys[e.keyCode] { engine.send("release", key) }
    }
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseMoved, .mouseEnteredAndExited,
            .activeInKeyWindow], owner: self, userInfo: nil)
        addTrackingArea(area)
        tracking = area
    }
    override func mouseMoved(with e: NSEvent) {
        guard let viewport = viewportForInput() else { return }
        let p = viewport.position(convert(e.locationInWindow, from: nil))
        (engine.movePointer(p) ? NSCursor.pointingHand : NSCursor.arrow).set()
    }
    override func mouseExited(with e: NSEvent) {
        engine.movePointer(CGPoint(x: -1, y: -1))
        NSCursor.arrow.set()
    }
    override func mouseDragged(with e: NSEvent) { mouseMoved(with: e) }
    override func rightMouseDragged(with e: NSEvent) { mouseMoved(with: e) }
    override func mouseDown(with e: NSEvent) {
        guard let viewport = viewportForInput() else { return }
        let local = convert(e.locationInWindow, from: nil)
        guard bounds.contains(local) else { return }
        let p = viewport.position(local)
        engine.send("pointerDown", e.buttonNumber, Double(p.x), Double(p.y),
                    e.buttonNumber == 1 || e.modifierFlags.contains(.control), false,
                    ["shiftKey": e.modifierFlags.contains(.shift),
                     "altKey": e.modifierFlags.contains(.option),
                     "ctrlKey": e.modifierFlags.contains(.control)])
    }
    override func mouseUp(with e: NSEvent) {
        let p = viewportForInput()?.position(convert(e.locationInWindow, from: nil))
        engine.send("release", e.buttonNumber, Double(p?.x ?? -1), Double(p?.y ?? -1))
    }
    override func rightMouseDown(with e: NSEvent) { mouseDown(with: e) }
    override func rightMouseUp(with e: NSEvent) { mouseUp(with: e) }
    override func scrollWheel(with e: NSEvent) {
        guard e.momentumPhase.isEmpty else { return }
        if e.phase == .began { scroll = 0 }
        scroll -= e.scrollingDeltaY
        if !e.hasPreciseScrollingDeltas || abs(scroll) >= 26 {
            engine.send("wheel", scroll)
            scroll = 0
        }
    }
}

final class Application: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuItemValidation {
    var window: NSWindow!
    var view: GameView!
    private var clock: FrameClock?
    private var networkActivity: NSObjectProtocol?
    private func updateClock() {
        guard let view, let window else { return }
        let networking = view.engine.networkActive
        clock?.requested = view.engine.needsTimedFrame || networking
        clock?.active = (window.isKeyWindow && !window.isMiniaturized) || networking
        if networking && networkActivity == nil {
            networkActivity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep,
                reason: "Foxlight multiplayer session")
        } else if !networking, let activity = networkActivity {
            ProcessInfo.processInfo.endActivity(activity)
            networkActivity = nil
        }
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let folder = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                     appropriateFor: nil, create: true)
            let engine = try Engine(store: SaveStore(folder.appendingPathComponent("Foxlight")), library: true)
            view = GameView(engine)
            window = NSWindow(contentRect: view.bounds, styleMask: [.titled,.closable,.resizable,.miniaturizable],
                              backing: .buffered, defer: false)
            window.title = "Лисий огонь"
            window.minSize = NSSize(width: 512, height: 320)
            window.contentView = view
            window.isReleasedWhenClosed = false
            window.delegate = self
            window.collectionBehavior = [.fullScreenPrimary]
            window.acceptsMouseMovedEvents = true
            window.makeFirstResponder(view)
            engine.toggle = { [weak self] in self?.window.toggleFullScreen(nil) }
            let menu = NSMenu()
            let main = NSMenu()
            menu.addItem(withTitle: "Foxlight", action: nil, keyEquivalent: "").submenu = main
            main.addItem(withTitle: "Об игре «Лисий огонь»", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
            main.addItem(.separator())
            main.addItem(withTitle: "Скрыть игру", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
            main.addItem(withTitle: "Завершить игру", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
            let game = NSMenu(title: "Игра")
            menu.addItem(withTitle: "Игра", action: nil, keyEquivalent: "").submenu = game
            for (name, key) in [("Управление", "H"), ("Задание", "Q"), ("Рюкзак", "B"),
                                ("Звук", "M")] {
                let item = game.addItem(withTitle: name + "   ·   " + key, action: #selector(action(_:)), keyEquivalent: "")
                item.representedObject = "Key" + key
                item.target = self
            }
            for (name, key) in [("Чертёж   ·   −", "Minus"), ("Проводка   ·   =", "Equal")] {
                let item = game.addItem(withTitle: name, action: #selector(action(_:)), keyEquivalent: "")
                item.representedObject = key
                item.target = self
            }
            let fullscreen = game.addItem(withTitle: "Полный экран", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            fullscreen.keyEquivalentModifierMask = [.command, .control]
            game.addItem(.separator())
            game.addItem(withTitle: "Закрыть окно", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
            let admin = NSMenu(title: "Админ")
            menu.addItem(withTitle: "Админ", action: nil, keyEquivalent: "").submenu = admin
            let flight = admin.addItem(withTitle: "Noclip   ·   N", action: #selector(action(_:)), keyEquivalent: "")
            flight.target = self
            flight.representedObject = "KeyN"
            NSApp.mainMenu = menu
            view.onFrameError = { [weak self] error in self?.failure(error) }
            window.center()
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
            let clock = FrameClock { [weak self] in self?.paint() }
            self.clock = clock
            engine.onFrameDemandChange = { [weak self] _ in self?.updateClock() }
            updateClock()
        } catch { failure(error) }
    }
    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        guard let key = item.representedObject as? String else { return true }
        if key == "KeyN" {
            item.state = view.engine.send("status").forProperty("noclip").toBool() ? .on : .off
        }
        return view.engine.send("commandEnabled", key).toBool()
    }
    @objc func action(_ sender: NSMenuItem) {
        if let key = sender.representedObject as? String { view.engine.send("keyDown", key) }
    }
    func paint() {
        guard view.engine.needsTimedFrame || view.engine.networkActive else { updateClock(); return }
        if window.isKeyWindow && !window.isMiniaturized && !NSApp.isHidden {
            view.needsDisplay = true
        } else if view.engine.networkActive {
            // Hidden/minimized views are not drawn by AppKit. Advance the JS
            // session explicitly so guests still receive state and heartbeats.
            do { _ = try view.engine.frame(CACurrentMediaTime() * 1000) }
            catch { failure(error) }
        }
        updateClock()
    }
    func failure(_ error: Error) {
        clock = nil
        let alert = NSAlert(error: error)
        alert.runModal()
        NSApp.terminate(nil)
    }
    func windowDidResize(_ notification: Notification) { view.needsDisplay = true }
    private let exitCheck = ExitCheck()

    private func requestExit() -> Bool {
        guard let view else { return true }
        return exitCheck.request(save: { view.engine.send("blur").toBool() }) {
            let alert = NSAlert()
            alert.alertStyle = .warning
            alert.messageText = "Не удалось сохранить мир"
            let changed = view.engine.send("status").forProperty("saveConflict").toBool()
            alert.informativeText = changed
                ? "Файл мира изменён вне этого окна. Foxlight сохранил версию на диске. Если выйти без сохранения, изменения в этом окне будут потеряны."
                : "Проверьте свободное место и доступ к папке сохранений. Если выйти сейчас, изменения после последнего сохранения будут потеряны."
            alert.addButton(withTitle: "Повторить запись")
            alert.addButton(withTitle: "Отмена").keyEquivalent = "\u{1b}"
            alert.addButton(withTitle: "Выйти без сохранения").hasDestructiveAction = true
            switch alert.runModal() {
            case .alertFirstButtonReturn: return .retry
            case .alertThirdButtonReturn: return .discard
            default: return .cancel
            }
        }
    }

    func windowDidBecomeKey(_ notification: Notification) { updateClock() }
    func windowDidMiniaturize(_ notification: Notification) { updateClock() }
    func windowDidDeminiaturize(_ notification: Notification) { updateClock() }
    func windowDidResignKey(_ notification: Notification) {
        if !exitCheck.handlesFocusLoss { view.engine.send("blur") }
        updateClock()
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool { requestExit() }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        requestExit() ? .terminateNow : .terminateCancel
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        clock = nil
        if !exitCheck.approved { view?.engine.send("save") }
        view?.engine.send("closeDiagnostics")
    }
}

if CommandLine.arguments.contains("--self-test") {
    do { try selfTest() } catch { fputs("FAIL \(error)\n", stderr); exit(1) }
} else {
    guard CGMainDisplayID() != 0 || CGSessionCopyCurrentDictionary() != nil else {
        fputs("Для открытия окна запустите Foxlight.app из Finder в графическом сеансе macOS.\n", stderr)
        exit(1)
    }
    let app = NSApplication.shared
    let delegate = Application()
    app.setActivationPolicy(.regular)
    app.delegate = delegate
    app.run()
}
