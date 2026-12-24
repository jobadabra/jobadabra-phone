Pod::Spec.new do |s|
  s.name = 'CodeScanner'
  s.version = '0.1.0'
  s.summary = 'Reads the QR code on the computer with the camera'
  s.license = 'UNLICENSED'
  s.author = 'Jobadabra'
  s.homepage = 'https://www.jobadabra.top'
  s.platforms = {:ios => '16.4'}
  s.swift_version = '5.9'
  s.source = {git: ''}
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
