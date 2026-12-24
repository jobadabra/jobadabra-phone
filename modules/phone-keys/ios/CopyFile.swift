import ExpoModulesCore
import Foundation

final class BadName: Exception, @unchecked Sendable {
  override var reason: String { "not a connection's name" }
}

/// The locked copy of one connection: a file only this app can read, only while the iPhone is unlocked, and in no backup. Its key is in the Keychain (KeyStore).
struct CopyFile {
  private let file: URL

  init(_ name: String) throws {
    guard !name.isEmpty, name.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber) }) else { throw BadName() }
    file = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent("phone-copy", isDirectory: true).appendingPathComponent("\(name).locked")
  }

  func write(_ text: String) throws {
    var folder = file.deletingLastPathComponent(), out = URLResourceValues()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    out.isExcludedFromBackup = true
    try folder.setResourceValues(out)   // on the folder: an atomic write replaces the file, and its marks with it
    try Data(text.utf8).write(to: file, options: [.atomic, .completeFileProtection])
  }

  /// nil only when there is none; a file that cannot be read throws, so it never looks like "no lists".
  func read() throws -> String? {
    guard FileManager.default.fileExists(atPath: file.path) else { return nil }
    return try String(contentsOf: file, encoding: .utf8)
  }

  func remove() throws { if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) } }
}
