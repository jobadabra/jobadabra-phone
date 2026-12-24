// Runs the phone's own Sealing.swift on what run.mjs locked, and hands back what it opened and one signed press. Made-up keys only.
import CryptoKit
import Foundation

let given = try JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile()) as! [String: String]
func data(_ name: String) -> Data { Data(base64Encoded: given[name]!)! }
func refused<T>(_ job: () throws -> T) -> Bool { (try? job()) == nil }

let key = try Sealing.openLock(agree: data("agree"), from: data("hello"), lock: data("lock"), about: given["lockAbout"]!, code: data("code"))
let later = try Sealing.openLock(agree: data("agree"), from: data("hello"), lock: data("later"), about: given["lockAbout"]!, code: Data())
let copy = try Sealing.openCopy(data("copy"), key: key, about: given["copyAbout"]!)
let sent = try Sealing.openSent(agree: data("agree"), from: data("worker"), sealed: data("sent"), about: given["sentAbout"]!)
let press = try Sealing.press(Data(given["press"]!.utf8), key: key, sign: data("sign"), about: given["pressAbout"]!)
let wrong = [
  refused { try Sealing.openCopy(data("copy"), key: key, about: given["copyAbout"]! + "1") },
  refused { try Sealing.openLock(agree: data("agree"), from: data("hello"), lock: data("lock"), about: given["lockAbout"]!, code: Data()) },
  refused { try Sealing.openLock(agree: data("agree"), from: data("hello"), lock: data("later"), about: given["lockAbout"]! + "1", code: Data()) },
  refused { try Sealing.openSent(agree: data("agree"), from: data("hello"), sealed: data("textLock"), about: given["lockAbout"]!) },   // locked right, under the label of a lock: only the label can refuse it
  refused { try Sealing.openLock(agree: data("agree"), from: data("worker"), lock: data("sent"), about: given["sentAbout"]!, code: Data()) },
  refused { try Sealing.openSent(agree: data("agree"), from: data("worker"), sealed: data("broken"), about: given["sentAbout"]!) },   // not text
  refused { try Sealing.openCopy(data("copy"), key: key, about: given["lockAbout"]!) },
]
let out: [String: Any] = ["key": key.base64EncodedString(), "later": later.base64EncodedString(), "copy": copy, "sent": sent, "signed": [Sealing.signed(data("signedData"), signature: data("signature"), by: data("signer")), Sealing.signed(data("copy"), signature: data("signature"), by: data("signer")), Sealing.signed(data("signedData"), signature: data("code"), by: data("signer"))], "press": press.base64EncodedString(), "refused": wrong]
print(String(decoding: try JSONSerialization.data(withJSONObject: out), as: UTF8.self))
