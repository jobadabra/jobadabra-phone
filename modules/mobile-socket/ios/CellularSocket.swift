import Foundation
import Network

/// One TCP connection that may only use mobile data. Its name is looked up over mobile data too.
final class CellularSocket {
  private let connection: NWConnection
  private let queue = DispatchQueue(label: "mobile-socket")
  private var ended = false

  init(host: String, port: UInt16) {
    let parameters = NWParameters.tcp
    parameters.requiredInterfaceType = .cellular
    connection = NWConnection(host: NWEndpoint.Host(host), port: NWEndpoint.Port(rawValue: port)!, using: parameters)
  }

  func open(seconds: Double, done: @escaping (Result<String, Error>) -> Void) {
    var answered = false
    let answer = { (result: Result<String, Error>) in
      if answered { return }
      answered = true
      done(result)
    }
    connection.stateUpdateHandler = { [weak self] state in
      switch state {
      case .ready:
        if case let .hostPort(remote, _)? = self?.connection.currentPath?.remoteEndpoint { answer(.success("\(remote)")) } else { answer(.success("")) }
      case .failed(let error): answer(.failure(error))
      case .cancelled: answer(.failure(POSIXError(.ECANCELED)))
      default: break
      }
    }
    connection.start(queue: queue)
    queue.asyncAfter(deadline: .now() + seconds) { [weak self] in
      if answered { return }
      answer(.failure(POSIXError(.ETIMEDOUT)))
      self?.connection.cancel()
    }
  }

  /// Data, or nil once the other side has finished.
  func read(max: Int, done: @escaping (Result<Data?, Error>) -> Void) {
    queue.async {
      if self.ended { return done(.success(nil)) }
      self.connection.receive(minimumIncompleteLength: 1, maximumLength: max) { data, _, complete, error in
        if complete { self.ended = true }
        if let data, !data.isEmpty { return done(.success(data)) }
        if let error { return done(.failure(error)) }
        if complete { return done(.success(nil)) }
        self.read(max: max, done: done)
      }
    }
  }

  func write(_ data: Data?, done: @escaping (Error?) -> Void) {
    connection.send(content: data, contentContext: data == nil ? .finalMessage : .defaultMessage, isComplete: true, completion: .contentProcessed { done($0) })
  }

  func close() { connection.cancel() }
}
