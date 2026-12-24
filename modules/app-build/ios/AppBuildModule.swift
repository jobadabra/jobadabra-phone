// Until when iOS lets this build run: the end date in the signing file inside the app. A build signed with a free Apple account works for 7 days; one from the App Store has no such file.
import ExpoModulesCore

public class AppBuildModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AppBuild")
    Function("signedUntil") { () -> Double? in
      guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let file = try? Data(contentsOf: url),
        let from = file.range(of: Data("<?xml".utf8)), let to = file.range(of: Data("</plist>".utf8), in: from.lowerBound..<file.endIndex),
        let list = try? PropertyListSerialization.propertyList(from: file.subdata(in: from.lowerBound..<to.upperBound), format: nil) as? [String: Any],
        let end = list["ExpirationDate"] as? Date else { return nil }
      return end.timeIntervalSince1970 * 1000
    }
  }
}
