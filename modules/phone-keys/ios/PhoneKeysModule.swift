import CryptoKit
import ExpoModulesCore
import UIKit

final class KeychainTrouble: GenericException<OSStatus>, @unchecked Sendable {
  override var reason: String { "the Keychain answered \(param)" }
}
final class PhoneLocked: Exception, @unchecked Sendable {
  override var reason: String { "this iPhone is locked" }
}
final class NoSuchKey: Exception, @unchecked Sendable {
  override var reason: String { "this key is not on this iPhone" }
}

/// One pair of keys per connection, by name: `agree.<name>` opens what the computer locked for this phone, `sign.<name>` signs a press, `copy.<name>` is the copy's key.
public class PhoneKeysModule: Module {
  private let store = KeyStore()
  private static let started = "phone-keys-started"

  public func definition() -> ModuleDefinition {
    Name("PhoneKeys")

    // What the app knows of its computer (lib/connection.mjs), or null. Always the first call.
    // The Keychain outlives a deleted app, so a new install clears what an old one left. Its mark can be read only while the phone is unlocked.
    AsyncFunction("load") { () -> String? in
      guard UIApplication.shared.isProtectedDataAvailable else { throw PhoneLocked() }
      if !UserDefaults.standard.bool(forKey: Self.started) {
        try self.store.removeAll()
        UserDefaults.standard.set(true, forKey: Self.started)
      }
      return try self.store.read("known").map { String(decoding: $0, as: UTF8.self) }
    }.runOnQueue(.main)
    AsyncFunction("save") { (text: String) in try self.store.write("known", Data(text.utf8)) }

    // New keys under this name -> their two public halves, one after the other (65 bytes each).
    AsyncFunction("make") { (name: String) -> Data in
      let agree = P256.KeyAgreement.PrivateKey(), sign = P256.Signing.PrivateKey()
      try self.store.write("agree.\(name)", agree.rawRepresentation)
      try self.store.write("sign.\(name)", sign.rawRepresentation)
      return agree.publicKey.x963Representation + sign.publicKey.x963Representation
    }

    // Opens the copy's key, which the computer (`hello`, its public key) locked for this phone, and keeps it. `about` says which phone and which key the lock is for: another one's does not open.
    // `code`: for the first lock, the secret of the code this phone scanned: only the computer that showed it can allow this phone. Empty for a later lock from the same computer key.
    AsyncFunction("takeLock") { (name: String, hello: Data, lock: Data, about: String, code: Data) in
      guard let raw = try self.store.read("agree.\(name)") else { throw NoSuchKey() }
      let shared = try P256.KeyAgreement.PrivateKey(rawRepresentation: raw).sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: hello))
      let key = shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: code, sharedInfo: Data(about.utf8), outputByteCount: 32)
      let opened = try AES.GCM.open(AES.GCM.SealedBox(combined: lock), using: key, authenticating: Data(about.utf8))
      guard opened.count == 32 else { throw NoSuchKey() }
      try self.store.write("copy.\(name)", opened)
    }
    AsyncFunction("forget") { (name: String) in for kind in ["agree", "sign", "copy"] { try self.store.remove("\(kind).\(name)") } }

    Function("random") { (count: Int) -> Data in SymmetricKey(size: SymmetricKeySize(bitCount: count * 8)).withUnsafeBytes { Data($0) } }
    Function("sha256") { (data: Data) -> Data in Data(SHA256.hash(data: data)) }
    Function("hmac") { (key: Data, data: Data) -> Data in Data(HMAC<SHA256>.authenticationCode(for: data, using: SymmetricKey(data: key))) }
    // "iPhone17,3": the computer turns it into a name.
    Constant("model") { () -> String in
      var info = utsname()
      uname(&info)
      return withUnsafeBytes(of: &info.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
    }
  }
}
