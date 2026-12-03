import CoreGraphics
import Foundation
import ImageIO

struct AnimationList: Decodable { let animations: [Animation] }
struct Animation: Decodable { let name: String; let file: String; let frame_count: Int }

let root = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
let metadata = try JSONDecoder().decode(AnimationList.self, from: Data(contentsOf: root.appendingPathComponent("assets/metadata/animations.json")))
struct Measurement { let name: String; let frame: Int; let width: Int; let height: Int; let minX: Int; let minY: Int; let maxX: Int; let maxY: Int
  var visibleWidth: Int { maxX - minX + 1 }; var visibleHeight: Int { maxY - minY + 1 }
}
var results: [Measurement] = []
for animation in metadata.animations {
  let url = root.appendingPathComponent("public/assets/\(animation.file)")
  guard let source = CGImageSourceCreateWithURL(url as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
        let context = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8, bytesPerRow: image.width * 4,
          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue) else { fatalError("Cannot decode \(url.path)") }
  context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))
  guard let data = context.data?.assumingMemoryBound(to: UInt8.self) else { fatalError("No pixel data") }
  for frame in 0..<animation.frame_count {
    let left = frame * image.width / animation.frame_count, right = (frame + 1) * image.width / animation.frame_count
    var minX = right - left, minY = image.height, maxX = -1, maxY = -1
    for y in 0..<image.height { for x in left..<right where data[(y * image.width + x) * 4 + 3] > 0 {
      minX = min(minX, x - left); maxX = max(maxX, x - left); minY = min(minY, y); maxY = max(maxY, y)
    }}
    if maxY >= minY { results.append(Measurement(name: animation.name, frame: frame, width: right - left, height: image.height, minX: minX, minY: minY, maxX: maxX, maxY: maxY)) }
  }
}
let heights = Dictionary(grouping: results, by: \.name).mapValues { $0.map(\.visibleHeight).sorted() }
func median(_ values: [Int]) -> Double {
  let middle = values.count / 2
  return values.count.isMultiple(of: 2) ? Double(values[middle - 1] + values[middle]) / 2 : Double(values[middle])
}
let idleReference = median(heights["idle_blink"]!)
print("animation,frame,frame_width,frame_height,bbox_x,bbox_y,bbox_width,bbox_height,center_x,bottom_y,ratio,raw_height_vs_idle,source_scale_to_canvas,effective_scale_vs_previous_per_frame,rendered_height_before_css_px,rendered_height_after_css_px")
for item in results {
  let center = Double(item.minX + item.maxX + 1) / 2
  let animationHeights = heights[item.name]!
  let reference = median(animationHeights)
  let relativeToPrevious = Double(item.visibleHeight) / reference
  print("\(item.name),\(item.frame),\(item.width),\(item.height),\(item.minX),\(item.minY),\(item.visibleWidth),\(item.visibleHeight),\(String(format: "%.2f", center)),\(item.maxY + 1),\(String(format: "%.3f", Double(item.visibleWidth) / Double(item.visibleHeight))),\(String(format: "%.3f", Double(item.visibleHeight) / idleReference)),\(String(format: "%.3f", 240 / reference)),\(String(format: "%.3f", relativeToPrevious)),100.00,\(String(format: "%.2f", relativeToPrevious * 100))")
}
