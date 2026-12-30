import AppKit

// Runs inside the signed executable. Never touches a player's real save.
func selfTest() throws {
    try checkWorldLibrary()
    try checkExitRequests()
    // Unlike the AppKit run loop, the command-line smoke test does not
    // drain autoreleased JavaScriptCore objects between independent games.
    try autoreleasepool { try checkMainMenu() }
    try autoreleasepool { try checkDiagnosticsMenu() }
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    var store = SaveStore(dir)
    var game = try Engine(store: store, silent: true)
    func check(_ ok: Bool, _ why: String) throws { if !ok { throw GameError(why) } }
    func flag(_ name: String) -> Bool { game.send("status").forProperty(name).toBool() }
    try check(game.send("checkCreatures").toBool(), "48 creature sheets, 3456 atlas frames and 288 scorpion composites")
    var time = 0.0
    func step() throws -> CGImage {
        time += 1000 / 30
        return try game.frame(time)
    }
    func capture(_ img: CGImage, _ name: String) throws {
        if let path = ProcessInfo.processInfo.environment["FOX_CAPTURE"] {
            let data = NSBitmapImageRep(cgImage: img).representation(using: .png, properties: [:])!
            try data.write(to: URL(fileURLWithPath: path).appendingPathComponent(name + ".png"))
        }
    }
    try capture(step(), "creation")
    try check(game.send("status").forProperty("mode").toString() == "create", "New character")
    for digit in [1, 3, 4, 5, 2] {
        let key = "Digit\(digit)"
        game.send("keyDown", key)
        game.send("release", key)
        try capture(step(), "hero-\(digit)")
        game.send("save")
        try check(store.read("valley").isEmpty && store.read("foxlight.world.v2").isEmpty &&
                  store.read("foxlight.active").isEmpty, "Preview wrote a save for \(key)")
    }
    game.send("keyDown", "Enter")
    try check(game.send("status").forProperty("mode").toString() == "play", "Character confirmation")
    let freshWorld = try JSONSerialization.jsonObject(with: Data(store.read("foxlight.world.v2").utf8)) as! [String:Any]
    let freshSpec = freshWorld["mapSpec"] as? [String:Any]
    try check(freshWorld["version"] as? Int == 2 && freshSpec?["generatorVersion"] as? Int == 9 &&
              freshSpec?["size"] as? String == "small" && freshSpec?["seed"] is Int,
              "New hero creates a small generated world")
    try check(freshWorld["species"] as? String == "cat" && freshWorld["lives"] as? Int == 9,
              "Character save")
    try check(store.read("valley").isEmpty && store.read("foxlight.active") == "foxlight.world.v2",
              "New hero does not create a valley")
    try check(!GameView.needsAim("KeyK", modifiers: .shift) &&
              GameView.needsAim("KeyK", modifiers: []) &&
              GameView.needsAim("KeyI", modifiers: .shift), "Only parry Spark is cursor independent")
    try check(GameView.keys[27] == "Minus" && GameView.keys[24] == "Equal", "Building keys")
    let keypad: [UInt16] = [82, 83, 84, 85, 86, 87, 88, 89, 91, 92]
    for (digit, code) in keypad.enumerated() {
        try check(GameView.keys[code] == "Digit\(digit)", "Keypad digit \(digit)")
    }
    try check(GameView.keys[76] == "Enter" && GameView.keys[36] == "Enter", "Keypad and main Enter")
    game.send("keyDown", "Minus")
    _ = try step()
    try check(game.send("status").forProperty("mode").toString() == "blueprint", "Blueprint editor")
    try check(!game.needsTimedFrame, "Idle blueprint")
    game.send("point", 301, 171)
    try check(game.needsTimedFrame, "Blueprint pointer")
    _ = try step()
    try check(!game.needsTimedFrame, "Blueprint after pointer")
    game.send("keyDown", "Escape")
    game.send("keyDown", "Equal")
    try check(game.send("status").forProperty("mode").toString() == "play", "Circuit needs door")
    try check(GameView.keys[43] == "Comma", "Mythic blade key")
    try check(GameView.keys[9] == "KeyV" && GameView.keys[6] == "KeyZ", "Physical bow keys")
    _ = try step()
    try check(game.send("point", 437, 260).isUndefined, "No demo button")
    game.send("keyDown", "KeyV")
    try check(!flag("demo") && game.send("status").forProperty("mode").toString() == "play", "No demo action")
    game.send("keyDown", "Escape")
    _ = try step()
    game.send("pointerDown", 0, 256, 275, false, false)
    game.send("release", 0)
    _ = try step()
    try check(game.send("status").forProperty("mode").toString() == "worlds", "New world picker")
    let absentValley = game.send("point", 372, 225)
    try check(absentValley.isUndefined, "No valley creation or empty resume")
    try check(store.read("valley").isEmpty, "World picker does not create a valley")

    // Keep legacy mechanics checks in an isolated v1 save, never create a valley through UI.
    store = SaveStore(dir.appendingPathComponent("legacy"))
    let legacy: [String:Any] = [
        "version": 1, "species": "cat", "lives": 9, "clock": 0, "x": 256, "y": 208,
        "grid": ["version": 1, "chunks": [String:Any]()], "dirt": 0,
        "hp": 5, "mana": 5, "manaRecovery": 0, "stamina": 5,
        "lit": false, "knowsSpark": false, "bag": [0, 0, 0, 0], "fruit": 2,
        "crops": [-1, -1, -1], "timers": Array(repeating: 0, count: 19),
        "slimes": Array(repeating: 0, count: 8),
    ]
    let legacyData = try JSONSerialization.data(withJSONObject: legacy)
    try check(store.write("valley", String(decoding: legacyData, as: UTF8.self)) &&
              store.write("foxlight.active", "foxlight.valley.v1"), "Prepare legacy compatibility")
    game = try Engine(store: store, silent: true)
    time = 0
    _ = try step()
    try check(game.send("status").forProperty("mode").toString() == "play" &&
              game.send("status").forProperty("species").toString() == "cat", "Load active legacy valley")
    game.send("save")
    let created = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check(created["version"] as? Int == 1 && created["lives"] as? Int == 9, "Preserve legacy character")
    try check(created["hp"] as? Int == 100 && created["hpUnit"] as? String == "hp", "Legacy health migrated to HP")
    try autoreleasepool {
        let slot = SaveStore(dir.appendingPathComponent("spell-book"))
        var trained = created
        for field in ["lit","knowsSpark","grimoire","knowsIce","knowsBarrier","knowsHeal","knowsSummon"] {
            trained[field] = true
        }
        trained["sparkHits"] = 10
        trained["hp"] = 65
        let data = try JSONSerialization.data(withJSONObject: trained)
        try check(slot.write("valley", String(decoding: data, as: UTF8.self)), "Prepare trained player")
        let player = try Engine(store: slot, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        for code: UInt16 in [37,37,34,31] {
            guard let key = GameView.keys[code] else { throw GameError("Spell key missing") }
            player.send("point", 390, 185)
            player.send("keyDown", key)
            player.send("release", key)
            for _ in 0..<3 { now += 40; _ = try player.frame(now) }
            if code == 37 && now < 200 {
                try check(player.send("status").forProperty("mode").toString() == "grimoire", "Open grimoire")
                try check(!player.needsTimedFrame, "Idle grimoire")
            }
        }
        player.send("save")
        let result = try JSONSerialization.jsonObject(with: Data(slot.read("valley").utf8)) as! [String:Any]
        try check(result["mana"] as? Int == 1 && result["hp"] as? Int == 95, "Cast lance and heal")
    }
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("sword-charge"))
        try check(GameView.keys[5] == "KeyG" && GameView.keys[7] == "KeyX" && GameView.keys[3] == "KeyF", "Physical sword keys")
        try check(isolated.write("valley", store.read("valley")), "Prepare charged sword")
        let sword = try Engine(store: isolated, silent: true)
        _ = try sword.frame(1)
        sword.send("keyDown","KeyG")
        for i in 1...18 { _ = try sword.frame(1 + Double(i)*50) }
        sword.send("release","KeyG")
        _ = try sword.frame(951)
        sword.send("save")
        let released = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(released["stamina"] as? Int == 3, "Charged sword spends two on release")
    }
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("quiet-approach"))
        try check(isolated.write("valley", store.read("valley")), "Prepare Option input")
        let runner = try Engine(store: isolated, silent: true)
        var toggled = false
        runner.toggle = { toggled = true }
        _ = try runner.frame(1)
        runner.send("keyDown", "KeyF")
        runner.send("release", "KeyF")
        runner.send("keyDown", "AltLeft")
        runner.send("keyDown", "KeyD")
        for i in 1...8 { _ = try runner.frame(1 + Double(i)*40) }
        runner.send("release", "AltLeft")
        runner.send("save")
        let quiet = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let x = quiet["x"] as! Double
        try check(!toggled && x > 270 && x < 280, "F stays in play and Option slows the approach")
        for i in 9...16 { _ = try runner.frame(1 + Double(i)*40) }
        runner.send("release", "KeyD")
        runner.send("save")
        let normal = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check((normal["x"] as! Double) - x > 35, "Release Option resumes normal walking")
    }
    for jumpKey in ["KeyW", "Space"] {
        let isolated = SaveStore(dir.appendingPathComponent("dash-" + jumpKey))
        try check(isolated.write("valley", store.read("valley")), "Prepare dash")
        let runner = try Engine(store: isolated, silent: true)
        _ = try runner.frame(1)
        runner.send("keyDown", jumpKey)
        runner.send("keyDown", "KeyC")
        for i in 1...5 { _ = try runner.frame(1 + Double(i)*40) }
        runner.send("release", jumpKey)
        runner.send("release", "KeyC")
        runner.send("save")
        let dashSave = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(abs((dashSave["x"] as! Double)-320) < 0.01 && (dashSave["y"] as! Double) < 190 &&
                  dashSave["stamina"] as? Int == 4, "Jump and dash " + jumpKey)
        let resumed = try Engine(store: isolated, silent: true)
        _ = try resumed.frame(1)
        resumed.send("keyDown", "KeyC")
        for i in 1...5 { _ = try resumed.frame(1 + Double(i)*40) }
        resumed.send("release", "KeyC")
        resumed.send("save")
        let again = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(again["stamina"] as? Int == 3, "Repeat dash after reload")
        resumed.send("keyDown", "ShiftLeft")
        for i in 6...59 { _ = try resumed.frame(1 + Double(i)*40) }
        resumed.send("save")
        let guarded = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(guarded["stamina"] as? Int == 3, "Shift suspends stamina recovery")
        resumed.send("release", "ShiftLeft")
        for i in 60...113 { _ = try resumed.frame(1 + Double(i)*40) }
        resumed.send("save")
        let rested = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(rested["stamina"] as? Int == 5, "Dash recovery after reload")
    }
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("noclip"))
        try check(isolated.write("valley", store.read("valley")), "Prepare noclip")
        let player = try Engine(store: isolated, silent: true)
        _ = try player.frame(1)
        try check(GameView.keys[45] == "KeyN", "Physical N")
        player.send("keyDown", "KeyN")
        try check(player.send("status").forProperty("noclip").toBool(), "Enable noclip")
        player.send("keyDown", "KeyW")
        _ = try player.frame(61)
        player.send("release", "KeyW")
        player.send("keyDown", "KeyN")
        try check(!player.send("status").forProperty("noclip").toBool(), "Disable noclip")
        player.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check((saved["y"] as! Double) < (created["y"] as! Double) - 10, "Held flight")
    }
    // Both targets are within reach, so the active slot decides which one is hit.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("tools"))
        var initial = created
        initial["x"] = 418
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare tool switch")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        for key in ["Digit2", "Digit3"] {
            player.send("keyDown", key)
            player.send("release", key)
            player.send("keyDown", "KeyJ")
            for _ in 1...42 {
                now += 50
                _ = try player.frame(now)
            }
            player.send("release", "KeyJ")
            player.send("save")
            let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
            let expected = key == "Digit2" ? [0,1,0,0] : [0,1,1,0]
            try check(saved["bag"] as? [Int] == expected, "Tool switch " + key)
        }
    }
    // Collect both materials before building in a negative chunk.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("building"))
        var initial = created
        initial["x"] = -96
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare building")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        func advance(_ frames: Int) throws {
            for _ in 0..<frames {
                now += 50
                _ = try player.frame(now)
            }
        }
        func click(_ x: Int, _ y: Int, place: Bool = false, mine: Bool = false) throws {
            player.send("pointerDown", 0, x, y, place, false)
            if mine { try advance(17) }
            player.send("release", 0)
            try advance(14)
        }
        player.send("keyDown", "Digit2")
        player.send("release", "Digit2")
        player.send("keyDown", "KeyJ")
        try advance(30)
        player.send("release", "KeyJ")
        try advance(12)
        try click(248, 200, mine: true)
        try click(232, 200, mine: true)
        func selectMaterial(_ item: String) throws {
            player.send("save")
            let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
            let inventory = saved["inventory"] as? [String:Any]
            let cells = inventory?["cells"] as? [Any]
            guard let slot = cells?.firstIndex(where: { ($0 as? [String:Any])?["item"] as? String == item })
            else { throw GameError("Missing mined material " + item) }
            player.send("keyDown", "KeyB")
            player.send("release", "KeyB")
            try advance(1)
            let x = 44 + (slot % 10) * 27, y = 83 + (slot / 10) * 25
            try check(player.send("point", x, y).forProperty("id").toString() == "cell:" + String(slot), "Building cell")
            try click(x, y)
            try click(455, 257)
            player.send("keyDown", "KeyB")
            player.send("release", "KeyB")
            try advance(1)
            player.send("keyDown", "Digit0")
            player.send("release", "Digit0")
            try advance(1)
        }
        try click(280, 184, place: true) // A pickaxe cannot place the mined dirt.
        try selectMaterial("stone")
        try click(280, 184, place: true)
        try selectMaterial("dirt")
        try click(296, 184, place: true)
        try click(280, 184, place: true)
        player.send("save")
        let next = try Engine(store: isolated, silent: true)
        try capture(next.frame(1), "building-reloaded")
        next.send("save")
        let save = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let grid = save["grid"] as? [String:Any]
        let chunks = grid?["chunks"] as? [String:Any]
        let cells = chunks?["-1"] as? [String:[String:Any]]
        try check(cells?["-5,11"]?["front"] as? String == "stone" &&
                  cells?["-4,11"]?["front"] as? String == "dirt" &&
                  save["dirt"] as? Int == 1 && (save["bag"] as? [Int])?[1] == 0,
                  "Adjacent materials and rejected replacement after reload")
    }
    // Craft and install a discovered recipe through native input, then restart.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("discovery"))
        var initial = created
        initial["x"] = 264
        initial["bag"] = [0, 2, 2, 0]
        initial["chests"] = [232, 360].enumerated().map { index, x in
            ["id":index+1, "x":x, "y":208, "slots":[["item":"stone", "count":3]]] as [String:Any]
        }
        initial["workbenches"] = [["x":280, "y":208]]
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare recipes")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        for (x,y,id) in [(168,72,"pack"),(320,35,"craft"),(72,167,"recipe:R003"),
                         (340,150,"link:workbench"),(225,80,"recipes:back"),
                         (280,262,"make:R003"),(280,262,"make:R003"),(420,262,"place:R003"),(450,29,"pack")] {
            try check(player.send("point", x, y).forProperty("id").toString() == id, "Discovery hit " + id)
            player.send("pointerDown", 0, x, y, false, false)
            player.send("release", 0)
            now += 50
            _ = try player.frame(now)
        }
        let next = try Engine(store: isolated, silent: true)
        _ = try next.frame(1)
        next.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let stations = saved["stations"] as? [[String:Any]]
        try check(stations?.count == 1 && stations?.first?["item"] as? String == "furnace" &&
                  saved["bag"] as? [Int] == [0,0,0,0] &&
                  (saved["knownRecipes"] as? [String])?.sorted() == ["R003","R005","R006","R007","R029","R030","R034","R149","R243"] &&
                  (saved["chests"] as? [[String:Any]])?.compactMap { ($0["slots"] as? [Any])?.first is NSNull }.filter { $0 }.count == 2, "Recipe migration and furnace")
    }
    // R001 and R002 share one stock of ten wood.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("workshop"))
        var initial = created
        initial["x"] = 264
        initial["bag"] = [1, 3, 10, 2]
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare workshop")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        @discardableResult
        func click(_ x: Int, _ y: Int, _ id: String, _ right: Bool = false, _ mods: [String:Bool] = [:]) throws -> CGImage {
            try check(player.send("point", x, y).forProperty("id").toString() == id, "Workshop hit " + id)
            player.send("pointerDown", 0, x, y, right, false, mods)
            player.send("release", 0)
            now += 50
            return try player.frame(now)
        }
        try click(168, 72, "pack")
        try capture(click(320, 35, "craft"), "recipes-pack")
        try capture(click(216, 55, "recipes:ready"), "recipes-ready")
        try click(42, 55, "recipes:all")
        try click(72, 139, "recipe:R002")
        try capture(click(280, 262, "makeChest"), "recipes-missing")
        try click(340, 150, "link:workbench")
        try click(280, 262, "makeWorkbench")
        try capture(click(420, 262, "placeWorkbench"), "workshop-recipes")
        try click(225, 80, "recipes:back")
        try click(280, 262, "makeChest")
        try click(420, 262, "placeChest")
        try click(450, 29, "pack")
        player.send("pointerDown", 1, 288, 200, true, false)
        player.send("release", 1)
        now += 50
        _ = try player.frame(now)
        try click(340, 262, "renameChest")
        for letter in "Руда 1" { player.send("keyDown", "Text", String(letter)) }
        try capture(click(184, 214, "saveName"), "chest-actions")
        try click(426, 262, "moveChest")
        player.send("point", 240, 200)
        now += 50
        try capture(player.frame(now), "chest-target")
        player.send("pointerDown", 0, 240, 200, false, false)
        player.send("release", 0)
        now += 50
        _ = try player.frame(now)
        player.send("point", 240, 200)
        now += 50
        try capture(player.frame(now), "chest-name")
        player.send("pointerDown", 1, 240, 200, true, false)
        player.send("release", 1)
        now += 50
        _ = try player.frame(now)
        try capture(click(37, 99, "deposit:stone:0", true), "cursor-split")
        try capture(click(283, 99, "take:0"), "storage-grid")
        try click(450, 29, "pack")
        player.send("save")
        let next = try Engine(store: isolated, silent: true)
        try capture(next.frame(1), "workshop-reloaded")
        next.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let benches = saved["workbenches"] as? [[String:Int]]
        let chests = saved["chests"] as? [[String:Any]]
        let stack = (chests?.first?["slots"] as? [Any])?.first as? [String:Any]
        try check(saved["bag"] as? [Int] == [1,2,0,2] && benches?.first?["x"] == 280 &&
                  chests?.count == 1 && chests?.first?["name"] as? String == "Руда 1" &&
                  chests?.first?["x"] as? Int == 248 && stack?["item"] as? String == "stone" &&
                  stack?["count"] as? Int == 1, "Workshop and chest after restart")
    }
    // Isolate storage input from the world's chest acquisition rules.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("chests"))
        var initial = created
        initial["bag"] = [0, 999, 999, 0]
        initial["chests"] = [240, 288, 800].enumerated().map { index, x in
            var slots = Array<Any>(repeating: ["item":"ore", "count":999], count: 40)
            slots[0] = NSNull()
            if index == 1 {
                slots[0] = ["item":"stone", "count":998]
                slots[1] = ["item":"wood", "count":504]
            }
            return ["id": index + 1, "x": x, "y": 208, "slots": slots] as [String:Any]
        }
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare storage")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        @discardableResult
        func click(_ x: Int, _ y: Int, _ id: String, _ right: Bool = false, _ mods: [String:Bool] = [:]) throws -> CGImage {
            try check(player.send("point", x, y).forProperty("id").toString() == id, "Chest hit " + id)
            player.send("pointerDown", 0, x, y, right, false, mods)
            player.send("release", 0)
            now += 50
            return try player.frame(now)
        }
        try click(168, 72, "pack")
        try click(98, 83, "cell:2", false, ["altKey":true])
        try capture(click(300, 61, "stashMenu"), "stash-modes")
        try click(420, 242, "stashCancel")
        try click(357, 61, "chests")
        try click(385, 56, "chest:2")
        try capture(click(37, 99, "deposit:stone:0", true), "chest-manual")
        try click(283, 99, "take:0")
        try click(283, 99, "take:0", false, ["shiftKey":true])
        try click(75, 129, "deposit:stone:7", false, ["shiftKey":true])
        try click(264, 56, "stashMenu")
        try capture(click(245, 151, "stash:item"), "stash-item")
        player.send("save")
        let matched = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(matched["bag"] as? [Int] == [0, 998, 504, 0], "Matching stacks only")
        try click(177, 56, "stash")
        try click(264, 56, "stashMenu")
        try capture(click(245, 101, "stash:all"), "chest-stash")
        player.send("save")
        let next = try Engine(store: isolated, silent: true)
        _ = try next.frame(1)
        next.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let chests = saved["chests"] as? [[String:Any]]
        let filled = chests?.dropFirst().first?["slots"] as? [[String:Any]]
        try check(saved["bag"] as? [Int] == [0, 0, 504, 0] && saved["fruit"] as? Int == 2 &&
                  filled?.first?["count"] as? Int == 999 && filled?.dropFirst().first?["count"] as? Int == 999,
                  "Chest remainder and favorite after reload")
    }
    // Use real inventory tools. Ring slots remain empty until rings have a source.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("gear"))
        try check(isolated.write("valley", store.read("valley")), "Prepare equipment")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        _ = try player.frame(now)
        @discardableResult
        func click(_ x: Int, _ y: Int, _ id: String) throws -> CGImage {
            try check(player.send("point", x, y).forProperty("id").toString() == id, "Equipment hit " + id)
            player.send("pointerDown", 0, x, y, false, false)
            player.send("release", 0)
            now += 50
            return try player.frame(now)
        }
        try click(168, 72, "pack")
        try click(98, 83, "cell:2")
        try click(348, 208, "wear:mainHand")
        try click(125, 83, "cell:3")
        try capture(click(438, 208, "wear:offHand"), "gear-hands")
        try click(71, 83, "cell:1")
        try capture(click(372, 179, "wear:ring1"), "gear-rejected")
        try click(450, 29, "pack")
        player.send("save")
        let next = try Engine(store: isolated, silent: true)
        _ = try next.frame(1)
        next.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        try check(saved["gear"] as? [String:String] == ["mainHand":"pickaxe","offHand":"axe"],
                  "Equipment after rejected change and reload")
    }
    // Exercise the tenth shortcut through ordinary input in an isolated valley.
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("backpack"))
        var initial = created
        initial["hp"] = 60
        initial["bag"] = [1, 999, 100, 1]
        initial["dirt"] = 99
        initial["ore"] = 7
        initial["rareOre"] = 1
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare backpack")
        let player = try Engine(store: isolated, silent: true)
        var now = 1.0
        func click(_ x: Int, _ y: Int, _ id: String) throws -> CGImage {
            try check(player.send("point", x, y).forProperty("id").toString() == id, "Backpack hit " + id)
            player.send("pointerDown", 0, x, y, false, false)
            player.send("release", 0)
            now += 50
            return try player.frame(now)
        }
        _ = try player.frame(now)
        guard let tab = GameView.keys[48] else { throw GameError("Tab mapping missing") }
        for mode in ["pack", "play"] {
            player.send("keyDown", tab)
            player.send("release", tab)
            now += 50
            _ = try player.frame(now)
            try check(player.send("status").forProperty("mode").toString() == mode, "Tab toggle " + mode)
        }
        try capture(click(168, 72, "pack"), "pack-30")
        _ = try click(357, 35, "expand")
        _ = try click(233, 83, "cell:7")
        _ = try click(222, 61, "filter:equipment")
        try check(player.send("point", 233, 83).isUndefined, "Equipment filter hides the selected apple")
        _ = try click(126, 61, "filter:materials")
        _ = try click(455, 257, "slot9")
        _ = try click(233, 83, "cell:7")
        try capture(click(286, 208, "cell:59"), "pack-60")
        _ = try click(448, 35, "pack")
        player.send("save")
        let next = try Engine(store: isolated, silent: true)
        _ = try next.frame(1)
        next.send("keyDown", "Digit0")
        next.send("release", "Digit0")
        try capture(next.frame(51), "pack-quick")
        next.send("pointerDown", 0, 256, 182, false, false)
        next.send("release", 0)
        for i in 1...14 { _ = try next.frame(51 + Double(i) * 50) }
        next.send("keyDown", "KeyB")
        try capture(next.frame(801), "pack-used")
        next.send("save")
        let saved = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let layout = saved["inventory"] as? [String:Any]
        let shortcut = (layout?["quick"] as? [Any])?[9] as? [String:Any]
        try check(layout?["version"] as? Int == 3 && layout?["capacity"] as? Int == 60 && shortcut?["slot"] as? Int == 59,
                  "Expanded backpack and moved shortcut after filters and reload")
        try check(saved["hp"] as? Int == 100 && saved["fruit"] as? Int == 1 &&
                  saved["bag"] as? [Int] == [1, 999, 100, 1], "Tenth shortcut consumes one apple")
        next.send("pointerDown", 0, 286, 208, false, false, ["altKey":true])
        next.send("release", 0)
        _ = try next.frame(851)
        try check(next.send("point", 264, 35).forProperty("id").toString() == "sort", "Sort hit")
        next.send("pointerDown", 0, 264, 35, false, false)
        next.send("release", 0)
        try capture(next.frame(901), "pack-sorted")
        next.send("save")
        let sorted = try Engine(store: isolated, silent: true)
        _ = try sorted.frame(1)
        sorted.send("save")
        let reloaded = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        let pack = reloaded["inventory"] as? [String:Any]
        let apple = (pack?["cells"] as? [Any])?[0] as? [String:Any]
        let tenth = (pack?["quick"] as? [Any])?[9] as? [String:Any]
        try check(apple?["item"] as? String == "apple" && apple?["count"] as? Int == 1 && apple?["favorite"] as? Bool == true &&
                  tenth?["slot"] as? Int == 0, "Sorted favorite and tenth shortcut after reload")
    }
    try autoreleasepool {
        let isolated = SaveStore(dir.appendingPathComponent("wallet"))
        var initial = created
        initial["x"] = 315
        let data = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: data, as: UTF8.self)), "Prepare slime encounter")
        func walkOrFight(_ key: String, _ steps: Int, _ name: String) throws -> [String:Any] {
            let engine = try Engine(store: isolated, silent: true)
            _ = try engine.frame(1)
            engine.send("keyDown", key)
            for i in 1...steps { _ = try engine.frame(1 + Double(i) * 50) }
            engine.send("release", key)
            if key == "KeyD" { engine.send("keyDown", "KeyB") }
            try capture(engine.frame(51 + Double(steps) * 50), name)
            engine.send("save")
            return try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        }
        let drop = try walkOrFight("KeyJ", 38, "coin-drop")
        try check((drop["coinDrops"] as? [Any])?.count == 1 && drop["coins"] == nil, "One uncollected coin")
        let amount = (drop["coinDrops"] as? [[String:Any]])?.first?["amount"] as? Int ?? 0
        try check((1...2).contains(amount), "Valley coin reward")
        let wallet = try walkOrFight("KeyD", 9, "coin-wallet")
        try check(wallet["coins"] as? Int == amount && wallet["coinDrops"] == nil, "Pickup after reload")
    }
    for species in ["cat", "rabbit"] {
        let isolated = SaveStore(dir.appendingPathComponent(species))
        var initial = created
        initial["species"] = species
        initial["x"] = 280
        if species == "rabbit" {
            let wall = ["19,11": ["front":"stone"], "19,12": ["front":"stone"]]
            initial["grid"] = ["version": 1, "chunks": ["0": wall]] as [String:Any]
        }
        let bytes = try JSONSerialization.data(withJSONObject: initial)
        try check(isolated.write("valley", String(decoding: bytes, as: UTF8.self)), "Ability save")
        let player = try Engine(store: isolated, silent: true)
        try capture(player.frame(1), species + "-start")
        if species == "rabbit" { player.send("keyDown", "KeyS") }
        player.send("keyDown", "KeyR")
        player.send("release", "KeyR")
        _ = try player.frame(51)
        player.send("release", "KeyS")
        for i in 2...9 { _ = try player.frame(1 + Double(i)*50) }
        try capture(player.frame(501), species + "-ability")
        player.send("save")
        let result = try JSONSerialization.jsonObject(with: Data(isolated.read("valley").utf8)) as! [String:Any]
        if species == "rabbit" {
            try check(result["dirt"] as? Int == 2 && result["y"] as? Int == 240, "Rabbit tunnel")
        } else {
            try check(result["lives"] as? Int == 9, "Shadow must not spend lives")
        }
        player.send("keyDown", "Escape")
        try capture(player.frame(551), species + "-help")
    }
    let sizes: [(CGFloat, CGFloat, Int, Int)] = [
        (1024, 576, 512, 288), (1024, 640, 512, 320), (1024, 768, 512, 384),
        (1400, 577, 699, 288), (1024, 576, 512, 288),
    ]
    for (w, h, width, height) in sizes {
        let bounds = CGRect(x: 7, y: 13, width: w, height: h)
        let viewport = GameViewport(bounds)!
        try check(viewport.width == width && viewport.height == height, "Resize dimensions")
        let scale = viewport.imageRect.width / CGFloat(width)
        try check(abs(viewport.imageRect.height / CGFloat(height) - scale) < 1e-8, "Resize uniform scale")
        let corner = viewport.position(CGPoint(x: bounds.minX, y: bounds.maxY))
        let farCorner = viewport.position(CGPoint(x: bounds.maxX, y: bounds.minY))
        try check(corner.x >= -1e-8 && corner.y >= -1e-8 &&
                  farCorner.x <= CGFloat(width) + 1e-8 && farCorner.y <= CGFloat(height) + 1e-8,
                  "Resize coverage")
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            viewport.position(CGPoint(x: viewport.imageRect.minX + x * scale,
                                      y: viewport.imageRect.maxY - y * scale))
        }
        func hit(_ p: CGPoint) -> String {
            game.send("point", Double(p.x), Double(p.y)).forProperty("id").toString()
        }
        let frame = try game.frame(time, width: width, height: height)
        try check(frame.width == width && frame.height == height, "Native resize buffer")
        let pause = point(CGFloat(width) - 13, 23)
        try check(hit(pause) == "pause", "Pause hit after resize")
        try check(hit(point(CGFloat(width / 2) + 7, CGFloat(height) - 28)) == "slot4", "Slot hit after resize")
        game.send("pointerDown", 0, Double(pause.x), Double(pause.y), false, false)
        game.send("release", 0)
        try check(game.send("status").forProperty("mode").toString() == "help", "Pause after resize")
        _ = try game.frame(time, width: 512, height: height + 1)
        try check(game.send("point", 158, 232 + (height + 1 - 288) / 2).forProperty("id").toString() == "resume",
                  "Resize while paused")
        game.send("keyDown", "Escape")
    }
    try capture(step(), "start")
    game.send("keyDown","KeyM")
    game.send("keyDown","KeyA")
    for _ in 0..<14 { _ = try step() }
    game.send("release","KeyA")
    game.send("blur")
    try check(game.send("status").forProperty("mode").toString() == "help", "Pause")
    let saved = store.read("valley")
    let obj = try JSONSerialization.jsonObject(with: Data(saved.utf8)) as! [String:Any]
    try check((obj["x"] as! Double) < 230 && flag("persistence"), "Movement or save")
    let switches = ["numbers", "bars", "elite", "flashes", "trails", "edges"]
    func checkCombat(_ engine: Engine, enabled: Bool) throws {
        let options = engine.send("status").forProperty("combatOptions")!
        for key in switches {
            let value = options.forProperty(key)!
            try check(value.isBoolean && value.toBool() == enabled, "Combat option " + key)
        }
        try check(options.forProperty("shake").toDouble() == (enabled ? 0.5 : 0), "Camera shake")
        try check(options.forProperty("particles").toString() == (enabled ? "high" : "off"), "Particles")
    }
    try checkCombat(game, enabled: true)
    game.send("keyDown", "KeyC")
    _ = try step()
    try check(game.send("status").forProperty("mode").toString() == "combat", "Combat menu")
    for index in 1...8 {
        game.send("keyDown", "Digit" + String(index))
        game.send("release", "Digit" + String(index))
    }
    try checkCombat(game, enabled: false)
    try check(!store.read("foxlight.combat.v1").isEmpty && store.read("valley") == saved,
              "Combat settings must not overwrite the world")
    game.send("keyDown", "Escape")
    try check(game.send("status").forProperty("mode").toString() == "help", "Back to pause")
    game.send("keyDown","Escape")
    _ = try step()
    try check(game.send("point", 437, 260).isUndefined, "No legacy demo button")
    game.send("keyDown", "KeyV")
    try check(!flag("demo"), "No legacy demo action")
    game.send("save")
    try check(store.read("valley") == saved, "Removed demo shortcut changed live save")
    let reload = try Engine(store: SaveStore(store.directory), silent: true)
    _ = try reload.frame(1)
    try check(reload.send("status").forProperty("mute").toBool(), "Mute persistence")
    try checkCombat(reload, enabled: false)
    try check(reload.send("status").forProperty("mode").toString() == "play" &&
              reload.send("status").forProperty("species").toString() == "cat", "Species after reload")
    reload.send("keyDown","Space")
    _ = try reload.frame(30)
    reload.send("save")
    let restored = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check((restored["x"] as! Double) == (obj["x"] as! Double), "Position restore")
    // Load the same cat with the four quest items just beside the unlit beacon.
    var supplies = created
    supplies["x"] = 800
    supplies["bag"] = [1, 1, 1, 1]
    let prepared = try JSONSerialization.data(withJSONObject: supplies)
    try check(store.write("valley", String(decoding: prepared, as: UTF8.self)), "Prepare beacon visit")
    let visit = try Engine(store: store, silent: true)
    _ = try visit.frame(0)
    visit.send("keyDown", "KeyE")
    for i in 1...30 { _ = try visit.frame(Double(i) * 1000 / 30) }
    visit.send("release", "KeyE")
    try capture(visit.frame(1033), "awakening")
    visit.send("save")
    let litSave = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check(litSave["lit"] as? Bool == true && litSave["bag"] as? [Int] == [0, 0, 0, 0], "Beacon cost")
    func cast(_ session: Engine, _ start: Double, _ name: String, _ expected: Int) throws {
        session.send("point", 402, 98)
        session.send("keyDown", "KeyK")
        for i in 1...8 { _ = try session.frame(start + Double(i) * 1000 / 30) }
        session.send("release", "KeyK")
        try capture(session.frame(start + 300), name)
        session.send("save")
        let progress = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
        try check(progress["mana"] as? Int == expected && progress["stamina"] as? Int == 5 &&
                  progress["hp"] as? Int == 100, "Independent reserves after " + name)
    }
    try cast(visit, 1033, "spark", 4)
    let mage = try Engine(store: store, silent: true)
    try capture(mage.frame(1), "learned")
    try cast(mage, 1, "spark-reloaded", 3)
    // Load a mined shaft beneath the valley slime at x=354. The larger frame
    // keeps the landing above the belt. Compare the green sprite with the
    // same empty region before the fall, using the game's native RGBA pixels.
    var pit = created
    pit["x"] = 256
    var cells: [String:Any] = [:]
    for column in 20...24 {
        for row in 13...15 { cells["\(column),\(row)"] = ["front": NSNull()] }
    }
    pit["grid"] = ["version": 1, "chunks": ["0": cells]] as [String:Any]
    // Illuminate the landing so this sprite check measures the fall even underground.
    pit["decor"] = [["item": "torch", "x": 320, "y": 240] as [String:Any]]
    let pitData = try JSONSerialization.data(withJSONObject: pit)
    try check(store.write("valley", String(decoding: pitData, as: UTF8.self)), "Prepare slime shaft")
    let falling = try Engine(store: store, silent: true)
    func slimePixels(_ image: CGImage) -> Int {
        guard let data = image.dataProvider?.data, let rgba = CFDataGetBytePtr(data) else { return 0 }
        var count = 0
        for y in 280..<304 {
            for x in 320..<400 {
                let i = y * image.bytesPerRow + x * 4
                if rgba[i + 1] > 160 && Int(rgba[i + 1]) > Int(rgba[i + 2]) + 85 && rgba[i + 1] > rgba[i] { count += 1 }
            }
        }
        return count
    }
    let initial = try falling.frame(1, width: 512, height: 384)
    try capture(initial, "slime-start")
    for i in 1...17 { _ = try falling.frame(1 + Double(i) * 50, width: 512, height: 384) }
    let landed = try falling.frame(901, width: 512, height: 384)
    try capture(landed, "slime-landed")
    try check(slimePixels(landed) > slimePixels(initial) + 60, "Slime did not land inside shaft")
    // Centre the cat over one column, then dig with the real input bridge.
    // Aim follows the camera as the hero moves below the original frame.
    var mine = created
    mine["x"] = 264
    let mineData = try JSONSerialization.data(withJSONObject: mine)
    try check(store.write("valley", String(decoding: mineData, as: UTF8.self)), "Prepare descent")
    let digger = try Engine(store: store, silent: true)
    var clock = 1.0
    _ = try digger.frame(clock)
    digger.send("keyDown", "Digit2")
    digger.send("release", "Digit2")
    digger.send("point", 256, 232)
    clock += 16
    try capture(digger.frame(clock), "mining-blocked")
    // 840 ms completes an exact dig, but not a fallback that starts after 300 ms.
    digger.send("pointerDown", 0, 256, 232, false, false)
    for _ in 0..<14 {
        clock += 60
        _ = try digger.frame(clock)
    }
    digger.send("release", 0)
    digger.send("save")
    let blockedMine = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check(blockedMine["dirt"] as? Int == 0 && blockedMine["y"] as? Int == 208, "Mining through ground")
    // Hold the native pointer bridge across successive targets, then release.
    // An unreachable initial click must still select accessible ground on hold.
    try autoreleasepool {
        let holdStore = SaveStore(dir.appendingPathComponent("mining-hold"))
        try check(holdStore.write("valley", String(decoding: mineData, as: UTF8.self)), "Prepare held mining")
        let heldMiner = try Engine(store: holdStore, silent: true)
        _ = try heldMiner.frame(1)
        heldMiner.send("keyDown", "Digit2")
        heldMiner.send("release", "Digit2")
        heldMiner.send("pointerDown", 0, 256, 280, false, false)
        for i in 1...40 { _ = try heldMiner.frame(1 + Double(i) * 80) }
        heldMiner.send("release", 0)
        for i in 41...52 { _ = try heldMiner.frame(1 + Double(i) * 80) }
        heldMiner.send("save")
        let heldSave = try JSONSerialization.jsonObject(with: Data(holdStore.read("valley").utf8)) as! [String:Any]
        let count = (heldSave["dirt"] as? Int ?? 0) + ((heldSave["bag"] as? [Int])?[1] ?? 0)
        try check(count > 2 && (heldSave["y"] as? Int ?? 0) > 208, "Held mining selects successive targets")
        for i in 53...72 { _ = try heldMiner.frame(1 + Double(i) * 80) }
        heldMiner.send("save")
        let stoppedSave = try JSONSerialization.jsonObject(with: Data(holdStore.read("valley").utf8)) as! [String:Any]
        try check(NSDictionary(dictionary: heldSave["grid"] as? [String:Any] ?? [:]) ==
                  NSDictionary(dictionary: stoppedSave["grid"] as? [String:Any] ?? [:]), "Held mining stops on release")
        let restoredMiner = try Engine(store: holdStore, silent: true)
        for i in 1...20 { _ = try restoredMiner.frame(Double(i) * 80) }
        restoredMiner.send("save")
        let restoredSave = try JSONSerialization.jsonObject(with: Data(holdStore.read("valley").utf8)) as! [String:Any]
        try check(NSDictionary(dictionary: heldSave["grid"] as? [String:Any] ?? [:]) ==
                  NSDictionary(dictionary: restoredSave["grid"] as? [String:Any] ?? [:]), "Reload does not restore held mining")
    }
    for aim in [216, 200, 184, 168, 168, 168, 168] {
        digger.send("pointerDown", 0, 256, aim, false, false)
        for _ in 0..<14 {
            clock += 60
            _ = try digger.frame(clock)
        }
        digger.send("release", 0)
        for _ in 0..<14 {
            clock += 60
            _ = try digger.frame(clock)
        }
    }
    digger.send("save")
    let shaft = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check(shaft["y"] as? Int == 320 && shaft["dirt"] as? Int == 2 &&
              (shaft["bag"] as? [Int])?[1] == 5, "Digging and camera descent")
    digger.send("keyDown", "KeyQ")
    try capture(digger.frame(clock + 16), "mining-progress")
    let underground = try Engine(store: store, silent: true)
    try capture(underground.frame(1), "shaft")
    underground.send("save")
    let resumed = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    let skills = resumed["professions"] as? [String:Any]
    let practice = skills?["professions"] as? [String:[String:Any]]
    try check(practice?["mining"]?["xp"] as? Int == 25, "Mining progress after reload")
    try check(resumed["y"] as? Int == 320, "Underground reload")
    // The world picker must write a separate file and reopen the correct slot.
    underground.send("keyDown", "Escape")
    _ = try underground.frame(40)
    underground.send("pointerDown", 0, 256, 275, false, false)
    underground.send("release", 0)
    try capture(underground.frame(80), "worlds")
    try check(underground.send("status").forProperty("mode").toString() == "worlds", "World picker")
    let priorValley = store.read("valley")
    for key in ["Digit1", "Digit4", "Digit0", "Backspace", "Digit7", "Enter"] {
        underground.send("keyDown", key)
        underground.send("release", key)
    }
    _ = try underground.frame(120)
    underground.send("keyDown", "Digit2")
    underground.send("pointerDown", 0, 280, 216, false, false)
    for i in 1...17 { _ = try underground.frame(120 + Double(i) * 50) }
    underground.send("release", 0)
    underground.send("save")
    let worldKey = "foxlight.world.v2"
    let mapSave = try JSONSerialization.jsonObject(with: Data(store.read(worldKey).utf8)) as! [String:Any]
    let spec = mapSave["mapSpec"] as? [String:Any]
    try check(mapSave["version"] as? Int == 2 && mapSave["dirt"] as? Int == 1 &&
              spec?["seed"] as? Int == 147 && spec?["size"] as? String == "small" &&
              spec?["generatorVersion"] as? Int == 9, "World seed, size, version and mining")
    try check(store.read("valley") == priorValley && store.read("foxlight.active") == worldKey, "Independent valley")
    try checkPackMigration(store.directory, "foxlight.valley.v1", created)
    try checkPackMigration(store.directory, worldKey, mapSave)
    // These fixtures predate portals and use different terrain. Generate their
    // own lake where supported and never transplant routes from the v9 profile.
    var alternateTerrain = mapSave
    for field in ["water", "greenPortal", "gates", "forestWins", "miniSites", "treasureSites", "treasureLoot"] {
        alternateTerrain.removeValue(forKey: field)
    }
    // Exercise breath through the native bridge in a generated lake, away from player saves.
    try autoreleasepool {
        let lakeStore = SaveStore(dir.appendingPathComponent("lake-breath"))
        var save = alternateTerrain
        save["mapSpec"] = ["seed": 42, "size": "small", "generatorVersion": 7]
        save["species"] = "fox"
        save["x"] = 2152
        save["y"] = 208
        save.removeValue(forKey: "airSeconds")
        let data = try JSONSerialization.data(withJSONObject: save)
        try check(lakeStore.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare lake breath")
        let swimmer = try Engine(store: lakeStore, silent: true)
        var lakeTime = 1.0
        _ = try swimmer.frame(lakeTime)
        func lakeSteps(_ count: Int) throws {
            for _ in 0..<count {
                lakeTime += 50
                _ = try swimmer.frame(lakeTime)
            }
        }
        func lakeSave() throws -> [String:Any] {
            swimmer.send("save")
            return try JSONSerialization.jsonObject(with: Data(lakeStore.read(worldKey).utf8)) as! [String:Any]
        }
        try lakeSteps(20)
        let submerged = try lakeSave()
        let lakeSpec = submerged["mapSpec"] as? [String:Any]
        try check(lakeSpec?["seed"] as? Int == 42 && lakeSpec?["generatorVersion"] as? Int == 7 &&
                  submerged["gates"] == nil && submerged["greenPortal"] == nil, "Load the v7 lake without v9 routes")
        let air = submerged["airSeconds"] as? Double ?? 12
        try check(air > 0 && air < 12, "Underwater breath drains in native engine")
        swimmer.send("keyDown", "Escape")
        swimmer.send("release", "Escape")
        try check(swimmer.send("status").forProperty("mode").toString() == "help", "Pause underwater")
        try lakeSteps(20)
        let paused = try lakeSave()
        try check(abs((paused["airSeconds"] as? Double ?? 12) - air) < 1e-8, "Paused breath stays fixed")
        swimmer.send("keyDown", "Escape")
        swimmer.send("release", "Escape")
        swimmer.send("keyDown", "Space")
        swimmer.send("release", "Space")
        try lakeSteps(10)
        let surfaced = try lakeSave()
        try check((surfaced["airSeconds"] as? Double ?? 12) > air, "Surfacing replenishes breath")
        try lakeSteps(40)
        let redive = try lakeSave()
        try check((redive["airSeconds"] as? Double ?? 12) < 12, "Repeated dive drains breath")
        swimmer.send("keyDown", "KeyD")
        for _ in 0..<16 {
            let position = try lakeSave()["x"] as? Double ?? 0
            if position >= 2380 { break }
            if position < 2370 {
                swimmer.send("keyDown", "Space")
                swimmer.send("release", "Space")
            }
            try lakeSteps(10)
        }
        swimmer.send("release", "KeyD")
        try lakeSteps(60)
        let ashore = try lakeSave()
        try check((ashore["x"] as? Double ?? 0) >= 2380 && ashore["airSeconds"] == nil,
                  "Swimming and repeated jumps reach shore with full breath")

        // The same basin with a two-cell-high passage below a stone ceiling.
        var roof = [String: [String: String]]()
        for column in 132...137 { roof["\(column),10"] = ["front": "stone"] }
        save["grid"] = ["version": 1, "chunks": ["4": roof]]
        save["x"] = 2120
        let tunnelStore = SaveStore(dir.appendingPathComponent("lake-tunnel"))
        let tunnelData = try JSONSerialization.data(withJSONObject: save)
        try check(tunnelStore.write(worldKey, String(decoding: tunnelData, as: UTF8.self)), "Prepare flooded passage")
        let tunnel = try Engine(store: tunnelStore, silent: true)
        _ = try tunnel.frame(1)
        tunnel.send("keyDown", "KeyD")
        tunnel.send("keyDown", "Space")
        tunnel.send("release", "Space")
        for i in 1...20 { _ = try tunnel.frame(1 + Double(i)*50) }
        tunnel.send("release", "KeyD")
        tunnel.send("save")
        let under = try JSONSerialization.jsonObject(with: Data(tunnelStore.read(worldKey).utf8)) as! [String:Any]
        try check((under["x"] as? Double ?? 0) > 2170 && under["y"] as? Int == 208 &&
                  (under["airSeconds"] as? Double ?? 12) < 11.1, "Swim under rock without surfacing")
    }
    // Mature regional ground cover in v7, both while scrolling and on reload.
    for (region, x, y) in [("frost", -8992, 144), ("mushroom", -3280, 208), ("desert", 4192, 224)] {
        try autoreleasepool {
            let slot = SaveStore(dir.appendingPathComponent("rim-" + region))
            var save = alternateTerrain
            save["mapSpec"] = ["seed": 42, "size": "small", "generatorVersion": 7]
            save["clock"] = 840
            save["x"] = x + 8
            save["y"] = y
            let data = try JSONSerialization.data(withJSONObject: save)
            try check(slot.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + region)
            let walker = try Engine(store: slot, silent: true)
            _ = try walker.frame(1)
            walker.send("keyDown", "KeyD")
            walker.send("keyDown", "Space")
            for i in 1...12 { _ = try walker.frame(1 + Double(i) * 50) }
            walker.send("release", "Space")
            walker.send("release", "KeyD")
            walker.send("save")
            let moved = try JSONSerialization.jsonObject(with: Data(slot.read(worldKey).utf8)) as! [String:Any]
            try check((moved["x"] as? Double ?? 0) > Double(x+24), "Scroll across " + region)
            let reopened = try Engine(store: slot, silent: true)
            _ = try reopened.frame(1)
            reopened.send("save")
            let restored = try JSONSerialization.jsonObject(with: Data(slot.read(worldKey).utf8)) as! [String:Any]
            try check(restored["x"] as? Double == moved["x"] as? Double, "Reload " + region)
        }
    }
    // Load real trees in isolated slots and swing the axe through normal mouse input.
    for (kind, version, seed, x, y) in [
        ("valley", 6, 147, 447, 192), ("shade", 6, 147, -332, 208),
        ("green", 6, 147, 728, 192), ("maple", 6, 147, 508, 208),
        ("woodland", 1, 147, -1043, 192), ("woodland2", 2, 147, -1043, 192),
        ("palm", 6, 0, 2436, 144), ("wide", 6, 0, 1844, 160), ("tall", 6, 147, 1796, 160),
        ("fungus", 6, 147, -804, 208), ("violet", 6, 0, -836, 208)
    ] {
        try autoreleasepool {
            let name = "tree-" + kind
            let sample = SaveStore(dir.appendingPathComponent(name))
            var save = alternateTerrain
            save["mapSpec"] = ["seed": seed, "size": "small", "generatorVersion": version]
            save["x"] = x
            save["y"] = y
            save["bag"] = [0, 0, 0, 0]
            let data = try JSONSerialization.data(withJSONObject: save)
            try check(sample.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + name)
            let engine = try Engine(store: sample, silent: true)
            try capture(engine.frame(1), name)
            engine.send("keyDown", "Digit3")
            engine.send("release", "Digit3")
            for hit in 0..<3 {
                engine.send("pointerDown", 0, 256, y - 20, false, false)
                engine.send("release", 0)
                for i in 1...9 { _ = try engine.frame(1 + Double(hit * 9 + i) * 75) }
            }
            engine.send("save")
            let resumed = try Engine(store: sample, silent: true)
            try capture(resumed.frame(1), name + "-cut")
            resumed.send("save")
            let restored = try JSONSerialization.jsonObject(with: Data(sample.read(worldKey).utf8)) as! [String:Any]
            let timer = kind == "valley" ? (restored["timers"] as? [Double])?[3]
                : (restored["treeTimers"] as? [String:Double])?[String(x)]
            try check((restored["bag"] as? [Int])?[2] == 1 && (timer ?? 0) > 51, "Axe and reload " + name)
        }
    }
    // Dig from the desert surface into a natural sandstone chamber.
    // Keep this long sequence in the capture run, with a separate store.
    if ProcessInfo.processInfo.environment["FOX_CAPTURE"] != nil {
        let sandStore = SaveStore(dir.appendingPathComponent("sandstone"))
        var sand = alternateTerrain
        sand["mapSpec"] = ["seed":147, "size":"small", "generatorVersion":6]
        sand["x"] = 7000
        sand["y"] = 256
        let data = try JSONSerialization.data(withJSONObject: sand)
        try check(sandStore.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare sandstone route")
        let miner = try Engine(store: sandStore, silent: true)
        try capture(miner.frame(1), "sandstone-surface")
        func digFloor(_ engine: Engine, _ step: Int) throws {
            engine.send("pointerDown", 0, 256, 168, false, false)
            for frame in 1...(step == 26 ? 28 : 19) {
                if frame == 12 { engine.send("release", 0) }
                let stamp = 1 + Double((step-1)*19+frame)*75
                let image = try engine.frame(stamp)
                if step == 11 && frame == 11 { try capture(image, "sandstone-shaft") }
                if step == 26 && frame == 20 { try capture(image, "sandstone-hall") }
            }
        }
        miner.send("keyDown", "Digit2")
        miner.send("release", "Digit2")
        for step in 1...26 { try digFloor(miner, step) }
        miner.send("save")
        let arrival = try JSONSerialization.jsonObject(with: Data(sandStore.read(worldKey).utf8)) as! [String:Any]
        try check(arrival["y"] as? Int == 848 && arrival["ore"] as? Int == 2, "Sandstone arrival")
        let next = try Engine(store: sandStore, silent: true)
        try capture(next.frame(1), "sandstone-reload")
        next.send("keyDown", "Digit2")
        next.send("release", "Digit2")
        try digFloor(next, 1)
        next.send("save")
        let mined = try JSONSerialization.jsonObject(with: Data(sandStore.read(worldKey).utf8)) as! [String:Any]
        try check(mined["y"] as? Int == 864 && mined["ore"] as? Int == 3, "Sandstone ore after reload")
        try capture(next.frame(1450), "sandstone-mined")
    }
    // Natural ore floors on seed 147. Use isolated saves
    // and the real pick input; the regular world slot remains unchanged.
    for (name, x, y, resource) in [("crystal", -8648, 1504, "ore"), ("ice", -8536, 784, "ore"),
                                   ("depths", -5432, 4416, "rareOre"), ("mine", -1528, 6400, ""),
                                   ("forest", -1456, 320, ""), ("bank", -656, 160, ""),
                                   ("desert", 5552, 208, ""), ("jungle", 2464, 176, ""),
                                   ("sandstone", 7000, 848, "ore"), ("sandstone-edge", 3720, 1136, ""),
                                   ("sandstone-deep", 4584, 1056, "")] {
        try autoreleasepool {
            let caveStore = SaveStore(dir.appendingPathComponent(name))
            var chamber = alternateTerrain
            chamber["mapSpec"] = ["seed":147, "size":"small", "generatorVersion":6]
            chamber["x"] = x
            chamber["y"] = y
            let data = try JSONSerialization.data(withJSONObject: chamber)
            try check(caveStore.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + name)
            let miner = try Engine(store: caveStore, silent: true)
            try capture(miner.frame(1), "cave-" + name)
            if resource.isEmpty { return }
            miner.send("keyDown", "Digit2")
            miner.send("release", "Digit2")
            miner.send("pointerDown", 0, 256, 168, false, false)
            for i in 1...17 { _ = try miner.frame(1 + Double(i) * 50) }
            miner.send("release", 0)
            miner.send("save")
            let saved = try JSONSerialization.jsonObject(with: Data(caveStore.read(worldKey).utf8)) as! [String:Any]
            try check(saved[resource] as? Int == 1, "Mining " + resource + " in " + name)
        }
    }
    // Sample the same seeded scenery in all three sizes without editing a player's slot.
    if ProcessInfo.processInfo.environment["FOX_CAPTURE"] != nil {
        for (size, seed, edge, y) in [("small", 0, 3392, 192), ("medium", 323, 3440, 160),
                                      ("large", 999999, 4400, 304)] {
            let name = "seam-\(seed)"
            let sample = SaveStore(dir.appendingPathComponent(name))
            var save = alternateTerrain
            save["mapSpec"] = ["seed": seed, "size": size, "generatorVersion": 6]
            save["x"] = edge - 40
            save["y"] = y
            let data = try JSONSerialization.data(withJSONObject: save)
            try check(sample.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + name)
            for key in ["KeyD", "KeyA"] {
                let engine = try Engine(store: sample, silent: true)
                try capture(engine.frame(1, width: 768, height: 352), name + "-" + key)
                engine.send("keyDown", key)
                engine.send("keyDown", "Space")
                for i in 1...26 {
                    if i == 15 {
                        engine.send("release", "Space")
                        engine.send("release", key)
                    }
                    _ = try engine.frame(1 + Double(i) * 50)
                }
                engine.send("save")
                let state = try JSONSerialization.jsonObject(with: Data(sample.read(worldKey).utf8)) as! [String:Any]
                guard let x = state["x"] as? Double else { throw GameError(name) }
                try check(key == "KeyD" ? x > Double(edge) : x < Double(edge), "Cross " + name + " " + key)
            }
        }
        for (size, seed, x, y) in [("small", 147, 2488, 160), ("small", 876, 2856, 176),
                                   ("medium", 37, 2552, 176), ("medium", 323, 3000, 208),
                                   ("large", 1984, 2728, 192), ("large", 999999, 2656, 304),
                                   ("small", 0, -4660, 176), ("small", 147, -2928, 160),
                                   ("medium", 37, -7668, 160), ("medium", 323, -13756, 176),
                                   ("large", 1984, -20108, 176), ("large", 999999, -37184, 192)] {
            let region = x < 0 ? "frost" : "jungle"
            let name = "\(region)-\(size)-\(seed)"
            let sample = SaveStore(dir.appendingPathComponent(name))
            var save = alternateTerrain
            save["mapSpec"] = ["seed": seed, "size": size, "generatorVersion": 6]
            save["x"] = x
            save["y"] = y
            let data = try JSONSerialization.data(withJSONObject: save)
            try check(sample.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + name)
            let engine = try Engine(store: sample, silent: true)
            try capture(engine.frame(1, width: 1536, height: 384), name)
            if region == "frost" {
                try capture(engine.frame(1), name + "-play")
            }
            if seed == 147 {
                engine.send("keyDown", "KeyD")
                engine.send("keyDown", "Space")
                for i in 1...14 { _ = try engine.frame(1 + Double(i) * 50) }
                engine.send("release", "Space")
                engine.send("release", "KeyD")
                for i in 15...30 { _ = try engine.frame(1 + Double(i) * 50) }
                engine.send("save")
                let position = try JSONSerialization.jsonObject(with: Data(sample.read(worldKey).utf8)) as! [String:Any]
                let moved = position["x"] as? Double ?? 0
                try check(moved > Double(x + 32), "Walk through " + region)
                let resumed = try Engine(store: sample, silent: true)
                try capture(resumed.frame(1), region + "-resumed")
                resumed.send("save")
                let restored = try JSONSerialization.jsonObject(with: Data(sample.read(worldKey).utf8)) as! [String:Any]
                try check(restored["x"] as? Double == moved, region + " position after reload")
            }
        }
        for (size, seed, x, y) in [("small", 147, 5800, 256), ("small", 876, 5800, 256),
                                   ("medium", 147, 8328, 176), ("medium", 876, 8456, 224),
                                   ("large", 147, 11064, 176), ("large", 876, 11096, 256)] {
            let name = "desert-\(size)-\(seed)"
            let sample = SaveStore(dir.appendingPathComponent(name))
            var save = alternateTerrain
            save["mapSpec"] = ["seed": seed, "size": size, "generatorVersion": 6]
            save["x"] = x
            save["y"] = y
            let data = try JSONSerialization.data(withJSONObject: save)
            try check(sample.write(worldKey, String(decoding: data, as: UTF8.self)), "Prepare " + name)
            let engine = try Engine(store: sample, silent: true)
            try capture(engine.frame(1, width: 2048, height: 384), name)
        }
    }
    let worldReload = try Engine(store: store, silent: true)
    _ = try worldReload.frame(1)
    worldReload.send("keyDown", "Escape")
    _ = try worldReload.frame(40)
    worldReload.send("pointerDown", 0, 256, 275, false, false)
    _ = try worldReload.frame(80)
    worldReload.send("pointerDown", 0, 372, 225, false, false)
    _ = try worldReload.frame(120)
    worldReload.send("save")
    let back = try JSONSerialization.jsonObject(with: Data(store.read("valley").utf8)) as! [String:Any]
    try check(store.read("foxlight.active") == "foxlight.valley.v1" && back["y"] as? Int == 320, "Return to valley")
    try checkCombatRaster()
    try autoreleasepool { try checkCombatRoute(dir) }
    print("PASS · 3456 creature frames, independent world slots, seed, shaft, slime landing, camera, hero selection, native frames, input, pause, beacon, no demo, spell and reserves after reload")
}

// Exercise both old inventory layouts through the native store and a fresh engine.
private func checkPackMigration(_ dir: URL, _ key: String, _ original: [String:Any]) throws {
    let tools = ["sword", "pickaxe", "axe", "seeds"]
    let gear = ["mainHand":"pickaxe", "offHand":"axe"]
    for version in [1, 2] {
        let name = "inventory-\(version)-\(key)"
        let store = SaveStore(dir.appendingPathComponent(name))
        let total = version == 1 ? 999 * 27 + 7 : 1005
        var save = original
        save["bag"] = [0, total, 0, 0]
        save["gear"] = gear
        var materials = [Any](repeating: NSNull(), count: 15)
        var equipment = materials
        materials[0] = ["item":"stone", "count":999, "favorite":true] as [String:Any]
        if version == 2 {
            materials[1] = ["item":"stone", "count":2] as [String:Any]
            materials[2] = ["item":"stone", "count":4] as [String:Any]
        }
        for (i, tool) in tools.enumerated() {
            equipment[i] = ["item":tool, "count":1, "instanceId":"starter:" + tool] as [String:Any]
        }
        let quick: [[String:Any]] = [["section":"equipment","slot":1], ["section":"materials","slot":0]]
        save["inventory"] = ["version":version, "capacity":30, "materials":materials,
                             "equipment":equipment, "quick":quick] as [String:Any]
        let data = try JSONSerialization.data(withJSONObject: save)
        guard store.write(key, String(decoding: data, as: UTF8.self)) else { throw GameError(name) }
        var previous: NSDictionary?
        for pass in 1...2 {
            let engine = try Engine(store: store, silent: true)
            _ = try engine.frame(1)
            engine.send("save")
            let raw = Data(store.read(key).utf8)
            guard let loaded = try JSONSerialization.jsonObject(with: raw) as? [String:Any],
                  loaded["gear"] as? [String:String] == gear,
                  let pack = loaded["inventory"] as? NSDictionary, pack["version"] as? Int == 3,
                  let cells = pack["cells"] as? [Any], cells.count == (version == 1 ? 60 : 30),
                  let refs = pack["quick"] as? [Any], refs.count == 10,
                  (refs[0] as? [String:Int])?["slot"] == 16, (refs[1] as? [String:Int])?["slot"] == 0,
                  (cells[16] as? [String:Any])?["item"] as? String == "pickaxe",
                  (cells[0] as? [String:Any])?["favorite"] as? Bool == true,
                  previous == nil || previous == pack else { throw GameError("\(name) restart \(pass)") }
            let stacks = cells.compactMap { $0 as? [String:Any] }
            let ids = stacks.compactMap { $0["instanceId"] as? String }
            let stones = stacks.filter { $0["item"] as? String == "stone" }.compactMap { $0["count"] as? Int }
            guard ids.sorted() == tools.map({ "starter:" + $0 }).sorted(),
                  stones.reduce(0, +) == total, stones.allSatisfy({ (1...999).contains($0) }),
                  version == 1 || stones == [999, 2, 4] else { throw GameError(name + " stacks") }
            previous = pack
        }
    }
}

private func checkMainMenu() throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    defer { try? FileManager.default.removeItem(at: dir) }
    let store = SaveStore(dir)
    let game = try Engine(store: store, silent: true, library: true)
    let clock = FrameClock {}
    game.onFrameDemandChange = { [weak clock] in clock?.requested = $0 }
    clock.active = true
    @discardableResult
    func expect(_ mode: String, timed: Bool = true) throws -> CGImage {
        guard game.needsTimedFrame, clock.running else { throw GameError("No redraw on entry to " + mode) }
        let frame = try game.frame(100)
        guard game.send("status").forProperty("mode").toString() == mode else {
            throw GameError("Main menu expected " + mode)
        }
        let commands = ["KeyH", "KeyQ", "KeyB", "KeyM", "Minus", "Equal", "KeyN"]
        let enabled = commands.filter { game.send("commandEnabled", $0).toBool() }
        let expected: [String]
        switch mode {
        case "play": expected = commands
        case "help", "quest", "journey", "talents": expected = ["KeyH", "KeyQ", "KeyM"]
        case "pack": expected = ["KeyB"]
        default: expected = []
        }
        guard enabled == expected else { throw GameError("Menu commands in " + mode + ": " + enabled.description) }
        guard game.needsTimedFrame == timed, clock.running == timed else { throw GameError("Unexpected frame clock in " + mode) }
        if !timed && ["quest", "help", "pack", "talents", "journey", "combat"].contains(mode) {
            game.send("wheel", 1)
            guard !game.needsTimedFrame, !clock.running else { throw GameError("Ignored wheel restarted " + mode) }
        }
        return frame
    }
    func click(_ x: Int, _ y: Int) {
        game.send("pointerDown", 0, x, y, false, false)
        game.send("release", 0, x, y)
    }
    do {
        let title = try expect("title")
        guard let data = title.dataProvider?.data, let bytes = CFDataGetBytePtr(data),
              CFDataGetLength(data) == title.bytesPerRow * title.height else { throw GameError("Title pixels") }
        let original = Data(bytes: bytes, count: CFDataGetLength(data))
        game.send("keyDown", "Tab", "", true)
        game.send("keyDown", "Enter")
        let settings = try expect("settings", timed: false)
        guard let previous = title.dataProvider?.data, let current = settings.dataProvider?.data,
              previous as Data == original, current as Data != original else { throw GameError("Frame lifetime") }
    }
    clock.active = false
    guard !game.movePointer(CGPoint(x: 10, y: 10)), !game.needsTimedFrame,
          game.movePointer(CGPoint(x: 160, y: 72)) else { throw GameError("Settings pointer entry") }
    guard clock.requested, !clock.running else { throw GameError("Background frame demand") }
    clock.active = true
    try expect("settings", timed: false)
    clock.active = false
    clock.active = true
    guard !clock.running else { throw GameError("Unexpected timer on static settings") }
    guard game.movePointer(CGPoint(x: 340, y: 74)), !game.needsTimedFrame,
          !game.movePointer(CGPoint(x: -1, y: -1)) else { throw GameError("Settings pointer exit") }
    try expect("settings", timed: false)
    game.send("keyDown", "Tab")
    try expect("settings", timed: false)
    game.movePointer(CGPoint(x: 12, y: 11))
    try expect("settings", timed: false)
    game.send("keyDown", "Tab")
    game.movePointer(CGPoint(x: 14, y: 11))
    try expect("settings", timed: false)
    game.send("keyDown", "Escape")
    try expect("title")
    click(380, 134)
    try expect("library", timed: false)
    game.send("release", 0, 380, 134)
    game.send("keyDown", "ShiftLeft")
    game.send("release", "ShiftLeft")
    game.send("wheel", 1)
    guard !game.needsTimedFrame, !clock.running,
          game.send("status").forProperty("mode").toString() == "library"
        else { throw GameError("Ignored menu input restarted the clock") }
    game.send("keyDown", "Tab")
    game.send("release", "Tab")
    game.send("keyDown", "KeyA")
    game.send("wheel", -1)
    try expect("library", timed: false)
    game.send("keyDown", "Escape")
    try expect("title")
    click(380, 161)
    try expect("setup")
    click(120, 205)
    try expect("difficulty", timed: false)
    game.send("keyDown", "Escape")
    try expect("setup")
    click(340, 190)
    try expect("abilities", timed: false)
    click(80, 24)
    try expect("difficulty", timed: false)
    game.send("keyDown", "Escape")
    game.send("keyDown", "Enter")
    try expect("setup")
    guard (try store.slots()).isEmpty else { throw GameError("Closing nested difficulty created a world") }
    click(340, 190)
    try expect("abilities", timed: false)
    game.send("keyDown", "Escape")
    try expect("setup")
    guard let cat = GameView.keys[84], let four = GameView.keys[86],
          let five = GameView.keys[87], let enter = GameView.keys[76] else {
        throw GameError("Missing keypad mapping")
    }
    // Focus Fox, choose Cat on the keypad, then confirm the current choice.
    for _ in 0..<8 { game.send("keyDown", "Tab") }
    game.send("keyDown", cat, "2")
    game.send("keyDown", enter)
    try expect("setup")
    click(120, 125)
    guard !GameView.allowsRepeat("Backspace", in: game) else { throw GameError("Repeated deletion of selected seed") }
    game.send("keyDown", four, "4")
    game.send("keyDown", five, "5")
    guard GameView.allowsRepeat("Backspace", in: game),
          !GameView.allowsRepeat(enter, in: game),
          !GameView.allowsRepeat(cat, in: game) else { throw GameError("Draft repeat policy") }
    game.send("keyDown", "Backspace")
    click(120, 125)
    game.send("blur")
    game.send("keyDown", five, "5")
    game.send("keyDown", enter)
    try expect("setup")
    guard (try store.slots()).isEmpty else { throw GameError("Focus loss created a world") }
    click(350, 245)
    try expect("play")
    guard let key = (try store.slots()).first,
          let save = try JSONSerialization.jsonObject(with: Data(store.read(key).utf8)) as? [String:Any],
          let spec = save["mapSpec"] as? [String:Any], spec["seed"] as? Int == 45,
          save["species"] as? String == "cat" else { throw GameError("Draft after focus loss") }
    game.send("keyDown", "KeyQ")
    try expect("quest", timed: false)
    click(256, 249)
    try expect("talents", timed: false)
    game.send("keyDown", "Escape")
    try expect("play")
    game.send("keyDown", "KeyQ")
    try expect("quest", timed: false)
    game.send("keyDown", "KeyT")
    try expect("journey", timed: false)
    game.send("keyDown", "Escape")
    try expect("play")
    game.send("keyDown", "Tab")
    try expect("pack", timed: false)
    guard game.movePointer(CGPoint(x: 40, y: 80)), game.needsTimedFrame else {
        throw GameError("Pack cell hover")
    }
    _ = try game.frame(100)
    guard game.movePointer(CGPoint(x: 48, y: 83)), !game.needsTimedFrame, !clock.running else {
        throw GameError("Pack redrew inside the same cell")
    }
    game.send("point", 44, 83)
    guard game.needsTimedFrame else { throw GameError("Pack hover did not invalidate") }
    _ = try game.frame(100, width: 768, height: 432)
    guard !game.needsTimedFrame else { throw GameError("Pack redraw after resize") }
    _ = try game.frame(100)
    game.send("pointerDown", 1, 44, 83, true, false)
    try expect("pack")
    game.send("release", 1, 44, 83)
    try expect("pack", timed: false)
    game.send("keyDown", "Tab")
    try expect("play")
    guard game.send("blur").toBool() else { throw GameError("Save before quit") }
    try expect("help", timed: false)
    game.send("keyDown", "KeyC")
    try expect("combat", timed: false)
    game.send("keyDown", "Escape")
    try expect("help", timed: false)
    guard !game.movePointer(CGPoint(x: 455, y: 20)), !game.needsTimedFrame, !clock.running,
          game.movePointer(CGPoint(x: 256, y: 275)), game.needsTimedFrame, clock.running
        else { throw GameError("Pause hover did not follow active controls") }
    _ = try game.frame(125)
    guard game.movePointer(CGPoint(x: 260, y: 275)), !game.needsTimedFrame, !clock.running
        else { throw GameError("Pause hover inside the same button restarted the clock") }
    _ = try game.frame(150, width: 768, height: 432)
    guard !game.needsTimedFrame else { throw GameError("Pause redraw after resize") }
    game.send("keyDown", "Escape")
    guard game.needsTimedFrame else { throw GameError("Resume did not invalidate") }
    try expect("play")
    guard game.needsTimedFrame else { throw GameError("Play clock stopped") }
    game.send("keyDown", "Escape")
    try expect("help", timed: false)
    guard !game.needsTimedFrame else { throw GameError("Keyboard pause redraw") }
    click(256, 275)
    try expect("title")
    guard game.needsTimedFrame else { throw GameError("Title clock stopped") }
    click(380, 161)
    try expect("library", timed: false)
    game.send("keyDown", "Escape")
    try expect("title")
    guard (try store.slots()).count == 1, store.read("valley").isEmpty,
          store.read("foxlight.world.v2").isEmpty else { throw GameError("World slot isolation") }
    let other = SaveStore(dir.appendingPathComponent("other"))
    guard (try other.slots()).isEmpty, other.read(key).isEmpty else { throw GameError("Profile isolation") }
    // Exercise the real Swift/JS bridge with a UTF-8 signature. Both windows
    // below must open the same revision and only the first may publish.
    guard store.write(key, "\u{FEFF}" + store.read(key)) else { throw GameError("Prepare UTF-8 world") }
    // Make the isolated folder temporarily inaccessible, then restore its original slot.
    let moved = dir.appendingPathExtension("offline")
    try FileManager.default.moveItem(at: dir, to: moved)
    defer { try? FileManager.default.removeItem(at: moved) }
    try Data("offline".utf8).write(to: dir, options: .withoutOverwriting)
    click(380, 161)
    try expect("library", timed: false)
    guard !store.available, game.send("status").forProperty("error").toString() == "Не удалось открыть список миров"
        else { throw GameError("Unreadable library appeared empty") }
    try FileManager.default.removeItem(at: dir)
    try FileManager.default.moveItem(at: moved, to: dir)
    game.send("keyDown", "Enter")
    try expect("library", timed: false)
    guard store.available, game.send("status").forProperty("error").toString() == "",
          (try store.slots()) == [key] else { throw GameError("Library retry") }
    game.send("keyDown", "Enter")
    try expect("play")
    guard game.send("status").forProperty("species").toString() == "cat"
        else { throw GameError("Retry lost the original hero") }
    let next = try Engine(store: store, silent: true, library: true)
    _ = try next.frame(1)
    next.send("keyDown", "Enter")
    _ = try next.frame(17)
    guard next.send("status").forProperty("species").toString() == "cat" else { throw GameError("World resume") }
    // Both engines opened the same revision. Only the first may update it.
    _ = try game.frame(200)
    game.send("keyDown", "KeyD")
    _ = try game.frame(275)
    game.send("release", "KeyD")
    guard game.send("blur").toBool() else { throw GameError("First world writer") }
    let updated = store.read(key)
    guard !next.send("blur").toBool(), next.send("status").forProperty("saveConflict").toBool(),
          store.read(key) == updated else { throw GameError("Stale world writer") }
}
