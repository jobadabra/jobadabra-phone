import CryptoKit
import Foundation

/// What is locked between this phone and its computer, byte for byte as jobadabra desktop/lib/phone-pair.js, phone-link.js and phone-presses.js make it. No Expo and no Keychain here, so test/sealing/ can run it on a Mac.
/// Invariant: each use has its own label, checked here and not by the JavaScript: the same private key opens a lock (which holds the copy's key and never leaves native code) and a sent message (whose text does), so neither may ever pass as the other.
enum Sealing {
  enum Trouble: Error { case label, text }
  enum Label: String { case lock = "jobadabra lock 1 ", copy = "jobadabra copy 1 ", sent = "jobadabra sent 1 ", press = "jobadabra press 1 " }

  private static func told(_ about: String, _ label: Label) throws -> Data {
    let data = Data(about.utf8)
    guard data.starts(with: Data(label.rawValue.utf8)) else { throw Trouble.label }
    return data
  }
  private static func text(_ data: Data) throws -> String {
    guard let text = String(data: data, encoding: .utf8) else { throw Trouble.text }
    return text
  }
  /// Locked for one phone: the key comes from its own private key, the sender's public key `from`, and `code` (the secret of a scanned code, or nothing).
  private static func openFor(agree: Data, from: Data, sealed: Data, told: Data, code: Data) throws -> Data {
    let shared = try P256.KeyAgreement.PrivateKey(rawRepresentation: agree).sharedSecretFromKeyAgreement(with: P256.KeyAgreement.PublicKey(x963Representation: from))
    let key = shared.hkdfDerivedSymmetricKey(using: SHA256.self, salt: code, sharedInfo: told, outputByteCount: 32)
    return try AES.GCM.open(AES.GCM.SealedBox(combined: sealed), using: key, authenticating: told)
  }

  /// The copy's key, locked by the computer.
  static func openLock(agree: Data, from: Data, lock: Data, about: String, code: Data) throws -> Data {
    try openFor(agree: agree, from: from, sealed: lock, told: told(about, .lock), code: code)
  }
  /// A message our server locked for this phone. It says for whom it is, never who made it: anybody who knows the phone's public key can make one.
  static func openSent(agree: Data, from: Data, sealed: Data, about: String) throws -> String {
    try text(openFor(agree: agree, from: from, sealed: sealed, told: told(about, .sent), code: Data()))
  }
  static func openCopy(_ sealed: Data, key: Data, about: String) throws -> String {
    try text(AES.GCM.open(AES.GCM.SealedBox(combined: sealed), using: SymmetricKey(data: key), authenticating: told(about, .copy)))
  }

  /// Locked with the copy's key, then signed: the last 64 bytes, over `about` and the locked part.
  static func press(_ text: Data, key: Data, sign: Data, about: String) throws -> Data {
    let told = try told(about, .press), box = try AES.GCM.seal(text, using: SymmetricKey(data: key), authenticating: told)
    let sealed = box.nonce.withUnsafeBytes { Data($0) } + box.ciphertext + box.tag
    let signed = try P256.Signing.PrivateKey(rawRepresentation: sign).signature(for: told + sealed)
    return sealed + signed.rawRepresentation
  }
  /// Whether `signature` (64 bytes) over `data` was made with this key's private half. Anything malformed is a no.
  static func signed(_ data: Data, signature: Data, by key: Data) -> Bool {
    guard let key = try? P256.Signing.PublicKey(x963Representation: key), let signature = try? P256.Signing.ECDSASignature(rawRepresentation: signature) else { return false }
    return key.isValidSignature(signature, for: data)
  }
}
