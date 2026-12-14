import AppKit

// Artwork coordinates use a bottom-left origin. Keep the tabs inside the Mac icon grid.
let artwork = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("CalendarArt.png")
let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let image = NSBitmapImageRep(data: try Data(contentsOf: artwork))!.cgImage!
let page = CGRect(x: 62, y: 30, width: 1124, height: 1120)
let scale = 787 / page.width
// Clip faint cutout fringes before adding the system-sized shadow.
let silhouette = CGMutablePath()
silhouette.addRoundedRect(in: page.insetBy(dx: 2, dy: 2), cornerWidth: 215, cornerHeight: 215)
for x in [286, 861] {
    silhouette.addRoundedRect(in: CGRect(x: x, y: 1090, width: 105, height: 120),
                              cornerWidth: 36, cornerHeight: 36)
}

func render(_ size: Int) throws -> Data {
    let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    let unit = CGFloat(size) / 1024
    ctx.scaleBy(x: unit, y: unit)
    // A continuous blush backing prevents macOS from adding a large gray tile.
    let base = CGRect(x: 100, y: 100, width: 824, height: 824)
    ctx.setFillColor(NSColor(srgbRed: 0.95, green: 0.815, blue: 0.81, alpha: 1).cgColor)
    ctx.addPath(CGPath(roundedRect: base, cornerWidth: 185, cornerHeight: 185, transform: nil))
    ctx.fillPath()
    ctx.translateBy(x: 512 - page.midX * scale, y: 495 - page.midY * scale)
    ctx.scaleBy(x: scale, y: scale)
    ctx.interpolationQuality = .high
    ctx.setShadow(offset: CGSize(width: 0, height: -12 * unit), blur: 21 * unit,
                  color: CGColor(gray: 0, alpha: 0.23))
    ctx.beginTransparencyLayer(auxiliaryInfo: nil)
    ctx.addPath(silhouette)
    ctx.clip()
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
    ctx.endTransparencyLayer()
    return NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!
}

for points in [16, 32, 128, 256, 512] {
    for density in [1, 2] {
        let filename = "icon_\(points)x\(points)" + (density == 2 ? "@2x" : "") + ".png"
        try render(points * density).write(to: output.appendingPathComponent(filename))
    }
}
