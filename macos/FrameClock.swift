import Foundation

// Keep the same run-loop source while idle, without polling the game for work.
final class FrameClock {
    private let timer: Timer
    var active = false { didSet { update() } }
    var requested = true { didSet { update() } }
    private(set) var running = false

    init(_ paint: @escaping () -> Void) {
        timer = Timer(fire: .distantFuture, interval: 1.0 / 60, repeats: true) { _ in paint() }
        RunLoop.main.add(timer, forMode: .common)
    }

    private func update() {
        let needed = active && requested
        guard needed != running else { return }
        running = needed
        timer.fireDate = needed ? Date() : .distantFuture
    }

    deinit { timer.invalidate() }
}
