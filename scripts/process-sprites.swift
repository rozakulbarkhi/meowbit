import CoreGraphics
import Foundation
import ImageIO

struct Animation: Decodable {
  let name: String
  let file: String
  let frame_count: Int
}

struct Metadata: Decodable {
  let animations: [Animation]
}

func fail(_ message: String) -> Never {
  fputs("sprite pipeline: \(message)\n", stderr)
  exit(1)
}

func load(_ url: URL) -> (CGImage, [UInt8]) {
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
        let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
    fail("could not decode \(url.path)")
  }
  let width = image.width, height = image.height
  var pixels = [UInt8](repeating: 0, count: width * height * 4)
  pixels.withUnsafeMutableBytes { raw in
    guard let context = CGContext(
      data: raw.baseAddress,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: width * 4,
      space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
    ) else { fail("could not create RGBA context for \(url.lastPathComponent)") }
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  }
  return (image, pixels)
}

func process(_ source: URL, destination: URL, frameCount: Int) throws -> (Int, [String]) {
  let (image, sourcePixels) = load(source)
  var pixels = sourcePixels
  let width = image.width, height = image.height
  guard width > 0, height > 1, frameCount > 0, width >= frameCount else {
    fail("invalid dimensions or frame count for \(source.lastPathComponent)")
  }
  let pixelCount = width * height
  var removedHaloPixels = 0
  if ["run.png", "walk.png", "idle_fidget.png", "look_around.png"].contains(source.lastPathComponent) {
    for pixel in 0..<pixelCount {
      let offset = pixel * 4
      let alpha = Int(pixels[offset + 3])
      let divisor = max(alpha, 1)
      let red = min(255, Int(pixels[offset]) * 255 / divisor)
      let green = min(255, Int(pixels[offset + 1]) * 255 / divisor)
      let blue = min(255, Int(pixels[offset + 2]) * 255 / divisor)
      let redFringe = red > 140 && green < 105 && blue < 120 && red > green * 3 / 2 && red > blue * 7 / 5
      let yellowFringe = red > 180 && green > 140 && blue < 100 && green > blue * 3 / 2
      if alpha > 0 && (redFringe || yellowFringe) {
        pixels[offset] = 0; pixels[offset + 1] = 0; pixels[offset + 2] = 0; pixels[offset + 3] = 0
        removedHaloPixels += 1
      }
    }
  }
  var visited = [UInt8](repeating: 0, count: pixelCount)
  var queue = [Int](repeating: 0, count: pixelCount)
  var head = 0, tail = 0
  func isBackground(_ pixel: Int) -> Bool {
    let i = pixel * 4
    let alpha = Int(pixels[i + 3])
    let red = Int(pixels[i]), green = Int(pixels[i + 1]), blue = Int(pixels[i + 2])
    return alpha >= 250
      && min(red, green, blue) >= 195
      && max(red, green, blue) - min(red, green, blue) <= 24
  }
  func add(_ x: Int, _ y: Int) {
    let pixel = y * width + x
    if visited[pixel] == 0 && isBackground(pixel) {
      visited[pixel] = 1
      queue[tail] = pixel
      tail += 1
    }
  }
  for x in 0..<width { add(x, 0); add(x, height - 1) }
  for y in 1..<(height - 1) { add(0, y); add(width - 1, y) }
  while head < tail {
    let pixel = queue[head]
    head += 1
    let x = pixel % width, y = pixel / width, offset = pixel * 4
    pixels[offset] = 0; pixels[offset + 1] = 0; pixels[offset + 2] = 0; pixels[offset + 3] = 0
    if x > 0 { add(x - 1, y) }
    if x + 1 < width { add(x + 1, y) }
    if y > 0 { add(x, y - 1) }
    if y + 1 < height { add(x, y + 1) }
  }

  var outputPixels = pixels
  let outputImage = outputPixels.withUnsafeMutableBytes { raw -> CGImage? in
    guard let context = CGContext(data: raw.baseAddress, width: width, height: height, bitsPerComponent: 8,
      bytesPerRow: width * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue) else { return nil }
    return context.makeImage()
  }
  guard let outputImage else { fail("could not encode output image") }
  try FileManager.default.createDirectory(at: destination.deletingLastPathComponent(), withIntermediateDirectories: true)
  guard let destinationRef = CGImageDestinationCreateWithURL(destination as CFURL, "public.png" as CFString, 1, nil) else {
    fail("could not create \(destination.path)")
  }
  CGImageDestinationAddImage(destinationRef, outputImage, nil)
  guard CGImageDestinationFinalize(destinationRef) else { fail("could not write \(destination.path)") }

  let (_, verifiedPixels) = load(destination)
  var summaries: [String] = []
  for frame in 0..<frameCount {
    let left = frame * width / frameCount
    let right = (frame + 1) * width / frameCount
    var visible = 0, transparent = 0, opaqueHorizontalEdges = 0
    for y in 0..<height {
      for x in left..<right {
        let alpha = verifiedPixels[(y * width + x) * 4 + 3]
        if alpha > 6 { visible += 1 } else { transparent += 1 }
        if (y == 0 || y == height - 1) && alpha > 6 { opaqueHorizontalEdges += 1 }
      }
    }
    guard visible > 0, transparent > 0, opaqueHorizontalEdges == 0 else {
      fail("frame \(frame + 1)/\(frameCount) failed transparency/content validation in \(source.lastPathComponent): visible=\(visible), transparent=\(transparent), opaqueHorizontalEdges=\(opaqueHorizontalEdges)")
    }
    summaries.append("frame \(frame + 1): \(visible) visible pixels, transparent edges")
  }
  return (tail + removedHaloPixels, summaries)
}

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let metadata = try JSONDecoder().decode(Metadata.self, from: Data(contentsOf: root.appendingPathComponent("assets/metadata/animations.json")))
var totalRemoved = 0
for animation in metadata.animations {
  let source = root.appendingPathComponent("assets/\(animation.file)")
  let destination = root.appendingPathComponent("public/assets/\(animation.file)")
  let result = try process(source, destination: destination, frameCount: animation.frame_count)
  totalRemoved += result.0
  print("\(animation.name): removed \(result.0) background pixels; validated \(result.1.count) frames")
}
print("Validated \(metadata.animations.count) strips and \(metadata.animations.reduce(0) { $0 + $1.frame_count }) frames; removed \(totalRemoved) background pixels.")
