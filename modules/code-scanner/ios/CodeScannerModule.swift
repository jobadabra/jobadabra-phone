import AVFoundation
import ExpoModulesCore

public class CodeScannerModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CodeScanner")

    // false: the person said no, or there is no camera.
    AsyncFunction("allow") { (promise: Promise) in
      guard AVCaptureDevice.default(for: .video) != nil else { return promise.resolve(false) }
      AVCaptureDevice.requestAccess(for: .video) { promise.resolve($0) }
    }
    View(CodeScannerView.self) { Events("onCode") }
  }
}

/// The live camera. It runs only while it is on the screen, looks for QR codes only, and tells the app one kind of them: the code of the person's own computer.
final class CodeScannerView: ExpoView, AVCaptureMetadataOutputObjectsDelegate {
  let onCode = EventDispatcher()
  private let session = AVCaptureSession()
  private let queue = DispatchQueue(label: "code-scanner")
  private lazy var preview = AVCaptureVideoPreviewLayer(session: session)
  private var ready = false
  private var told = ""

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    preview.videoGravity = .resizeAspectFill
    layer.addSublayer(preview)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    preview.frame = bounds
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    let shown = window != nil
    queue.async { [weak self] in
      guard let self else { return }
      if shown {
        self.prepare()
        if self.ready { self.session.startRunning() }
      } else if self.session.isRunning { self.session.stopRunning() }
    }
  }

  private func prepare() {
    if ready { return }
    let output = AVCaptureMetadataOutput()
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    guard let camera = AVCaptureDevice.default(for: .video), let input = try? AVCaptureDeviceInput(device: camera), session.canAddInput(input), session.canAddOutput(output) else { return }
    session.addInput(input)
    session.addOutput(output)
    guard output.availableMetadataObjectTypes.contains(.qr) else { return }
    output.setMetadataObjectsDelegate(self, queue: .main)
    output.metadataObjectTypes = [.qr]
    ready = true
  }

  func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject], from connection: AVCaptureConnection) {
    let texts = objects.compactMap { ($0 as? AVMetadataMachineReadableCodeObject)?.stringValue }
    guard let text = texts.first(where: { $0.hasPrefix("jobadabra-form://connect") }), text != told else { return }
    told = text
    onCode(["text": text])
  }
}
