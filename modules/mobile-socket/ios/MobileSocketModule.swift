import ExpoModulesCore

public class MobileSocketModule: Module {
  private var sockets: [Int: CellularSocket] = [:]
  private var next = 0
  private let lock = NSLock()

  private func socket(_ id: Int) -> CellularSocket? {
    lock.lock(); defer { lock.unlock() }
    return sockets[id]
  }
  private func keep(_ socket: CellularSocket) -> Int {
    lock.lock(); defer { lock.unlock() }
    next += 1
    sockets[next] = socket
    return next
  }
  private func drop(_ id: Int) {
    lock.lock()
    let gone = sockets.removeValue(forKey: id)
    lock.unlock()
    gone?.close()
  }
  private func closed(_ promise: Promise) { promise.reject("ERR_CLOSED", "the connection is closed") }

  public func definition() -> ModuleDefinition {
    Name("MobileSocket")

    AsyncFunction("open") { (host: String, port: Int, promise: Promise) in
      let socket = CellularSocket(host: host, port: UInt16(port))
      let id = self.keep(socket)
      socket.open(seconds: 15) { result in
        switch result {
        case .success(let address): promise.resolve(["id": id, "address": address])
        case .failure(let error):
          self.drop(id)
          promise.reject("ERR_OPEN", "no connection over mobile data: \(error.localizedDescription)")
        }
      }
    }
    AsyncFunction("read") { (id: Int, max: Int, promise: Promise) in
      guard let socket = self.socket(id) else { return self.closed(promise) }
      socket.read(max: max) { result in
        switch result {
        case .success(let data): promise.resolve(data)
        case .failure(let error): promise.reject("ERR_READ", error.localizedDescription)
        }
      }
    }
    AsyncFunction("write") { (id: Int, data: Data, promise: Promise) in
      guard let socket = self.socket(id) else { return self.closed(promise) }
      socket.write(data) { error in
        if let error { promise.reject("ERR_WRITE", error.localizedDescription) } else { promise.resolve(nil) }
      }
    }
    AsyncFunction("finish") { (id: Int, promise: Promise) in
      guard let socket = self.socket(id) else { return self.closed(promise) }
      socket.write(nil) { _ in promise.resolve(nil) }
    }
    Function("close") { (id: Int) in self.drop(id) }

    OnDestroy {
      for id in Array(self.sockets.keys) { self.drop(id) }
    }
  }
}
