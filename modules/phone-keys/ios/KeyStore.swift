import Foundation
import Security

/// Small secrets in the Keychain: readable only while this iPhone is unlocked, never in a backup for another device, never in iCloud.
struct KeyStore {
  let service = "top.jobadabra.phone.copy"

  private func query(_ name: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: name]
  }

  /// nil only when there is none. Any other trouble throws: "could not read" must never look like "not connected".
  func read(_ name: String) throws -> Data? {
    var ask = query(name), found: CFTypeRef?
    ask[kSecReturnData as String] = true
    let status = SecItemCopyMatching(ask as CFDictionary, &found)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess else { throw KeychainTrouble(status) }
    return found as? Data
  }

  func write(_ name: String, _ data: Data) throws {
    let value: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
    var status = SecItemUpdate(query(name) as CFDictionary, value as CFDictionary)
    if status == errSecItemNotFound { status = SecItemAdd(query(name).merging(value) { $1 } as CFDictionary, nil) }
    guard status == errSecSuccess else { throw KeychainTrouble(status) }
  }

  func remove(_ name: String) throws { try check(SecItemDelete(query(name) as CFDictionary)) }
  func removeAll() throws { try check(SecItemDelete([kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service] as CFDictionary)) }
  private func check(_ status: OSStatus) throws {
    guard status == errSecSuccess || status == errSecItemNotFound else { throw KeychainTrouble(status) }
  }
}
