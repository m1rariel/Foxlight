import Foundation
import JavaScriptCore

// Decode only persisted observations. All changes to the world go through Engine input.
private struct CombatSave: Decodable {
    struct MapSpec: Decodable {
        let seed, generatorVersion: Int
        let size: String
    }
    struct Encounters: Decodable {
        struct Enemy: Decodable {
            let id: String
            let hp: Int
            let x: Double
            let tutorial: Bool?
        }
        struct Defeat: Decodable, Equatable {
            let x, y, time: Double
        }
        let live: [Enemy]
        let avoid: [Defeat]
        var slime: Enemy? { live.first { $0.tutorial == true } }
    }
    let mapSpec: MapSpec
    let species: String
    let hp: Int
    let x: Double
    let bag: [Int]
    let encounters: Encounters
}

func checkCombatRoute(_ dir: URL) throws {
    for (index, species) in ["fox", "cat", "wolf", "raccoon", "rabbit"].enumerated() {
        let store = SaveStore(dir.appendingPathComponent("combat-" + species))
        var game = try Engine(store: store, silent: true)
        var now = 1.0
        func check(_ ok: Bool, _ stage: String) throws {
            if !ok { throw GameError("Combat route " + species + " · " + stage) }
        }
        func frames(_ count: Int = 1) throws {
            for _ in 0..<count {
                now += 60
                _ = try game.frame(now)
            }
        }
        func key(_ code: String) throws {
            game.send("keyDown", code)
            game.send("release", code)
            try frames()
        }
        func mode(_ expected: String) throws {
            try check(game.send("status").forProperty("mode").toString() == expected, expected)
        }
        func read() throws -> CombatSave {
            game.send("save")
            let slot = store.read("foxlight.active")
            try check(slot == "foxlight.world.v2", "active world")
            let save = try JSONDecoder().decode(CombatSave.self, from: Data(store.read(slot).utf8))
            try check(save.species == species && save.mapSpec.seed == 42 &&
                      save.mapSpec.generatorVersion == 9 && save.mapSpec.size == "small", "hero and world")
            return save
        }

        try frames()
        try mode("create")
        try key("Digit\(index + 1)")
        try check(game.send("point", 440, 26).forProperty("id").toString() == "worlds", "world picker")
        game.send("pointerDown", 0, 440, 26, false, false)
        game.send("release", 0)
        try frames()
        try mode("worlds")
        try key("Digit4")
        try key("Digit2")
        try key("Enter")
        try mode("play")
        let initial = try read()
        try check(initial.encounters.slime?.id == "slime" && initial.encounters.slime?.hp == 30 &&
                  initial.encounters.avoid.isEmpty, "live tutorial")

        game.send("keyDown", "KeyD")
        try frames(16)
        game.send("keyDown", "Space")
        try frames(11)
        game.send("release", "Space")
        try frames(9)
        game.send("release", "KeyD")
        let approach = try read()
        try check(approach.x > initial.x && approach.encounters.slime?.hp == 30 &&
                  abs((approach.encounters.slime?.x ?? initial.x) - approach.x) <= 34, "approach")
        game.send("pointerDown", 0, 290, 191, false, false)
        try frames(4)
        let hit = try read()
        try check(hit.encounters.slime?.hp == 20, "mouse strike")
        try key("KeyB")
        game.send("release", 0)
        try mode("pack")
        try key("Tab")
        try mode("play")
        try frames(10)
        let returned = try read()
        try check(returned.encounters.slime?.hp == 20, "no held strike after pack")
        game.send("keyDown", "KeyX")
        try frames(15)
        game.send("release", "KeyX")
        let won = try read()
        try check(won.hp > 0 && won.encounters.slime == nil && won.encounters.avoid.count == 1 &&
                  won.bag != initial.bag, "keyboard victory and loot")

        game = try Engine(store: store, silent: true)
        try frames()
        try mode("play")
        try check(game.send("status").forProperty("species").toString() == species, "loaded hero")
        let loaded = try read()
        try check(loaded.hp == won.hp && loaded.bag == won.bag && loaded.encounters.slime == nil &&
                  loaded.encounters.avoid == won.encounters.avoid, "victory after restart")
    }
}
