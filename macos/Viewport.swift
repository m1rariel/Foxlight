import CoreGraphics

struct GameViewport: Equatable {
    let width: Int
    let height: Int
    let imageRect: CGRect
    private let scale: CGFloat

    init?(_ bounds: CGRect) {
        guard bounds.width > 0, bounds.height > 0 else { return nil }
        let baseWidth = CGFloat(Engine.width), baseHeight = CGFloat(Engine.height)
        scale = min(bounds.width / baseWidth, bounds.height / baseHeight)
        width = max(Engine.width, Int(ceil(bounds.width / scale)))
        height = max(Engine.height, Int(ceil(bounds.height / scale)))
        // Rounding up gives coverage at both edges without changing the square pixels.
        let w = CGFloat(width) * scale, h = CGFloat(height) * scale
        imageRect = CGRect(x: bounds.midX - w / 2, y: bounds.midY - h / 2, width: w, height: h)
    }

    func position(_ point: CGPoint) -> CGPoint {
        CGPoint(x: (point.x - imageRect.minX) / scale, y: (imageRect.maxY - point.y) / scale)
    }
}
