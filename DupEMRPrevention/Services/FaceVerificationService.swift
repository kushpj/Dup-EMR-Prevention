import UIKit
import Vision

enum FaceVerificationError: Error {
    case noFaceDetected
    case featurePrintFailed
}

struct FaceVerificationResult {
    let isMatch: Bool
    /// 0 (no resemblance) ... 1 (identical crop).
    let similarity: Double
}

/// Prototype-grade on-device face comparison.
///
/// This crops the detected face region from each image and compares them
/// with Vision's generic image feature prints (`VNGenerateImageFeaturePrintRequest`).
/// It is **not** a production biometric matcher: it has no liveness or
/// anti-spoofing checks, and feature prints are tuned for general image
/// similarity rather than face recognition specifically. It exists to
/// demonstrate the check-in flow end-to-end. A production build should use
/// a vetted face-recognition SDK/vendor and run any biometric template
/// storage through the same security review as other PHI.
final class FaceVerificationService {
    /// Feature-print distance below this is treated as a match. Vision
    /// distances for this request type typically range roughly 0...2.
    private let matchDistanceThreshold: Float = 0.6

    func verify(capturedImage: UIImage, referenceImage: UIImage) async throws -> FaceVerificationResult {
        let capturedPrint = try await faceFeaturePrint(in: capturedImage)
        let referencePrint = try await faceFeaturePrint(in: referenceImage)

        var distance: Float = .greatestFiniteMagnitude
        try capturedPrint.computeDistance(&distance, to: referencePrint)

        let similarity = Double(max(0, 1 - (distance / 2)))
        return FaceVerificationResult(isMatch: distance < matchDistanceThreshold, similarity: similarity)
    }

    private func faceFeaturePrint(in image: UIImage) async throws -> VNFeaturePrintObservation {
        guard let cgImage = image.cgImage else {
            throw FaceVerificationError.noFaceDetected
        }

        let faceRequest = VNDetectFaceRectanglesRequest()
        let orientation = cgOrientation(from: image.imageOrientation)
        let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
        try handler.perform([faceRequest])

        guard let face = faceRequest.results?.first else {
            throw FaceVerificationError.noFaceDetected
        }

        guard let croppedImage = crop(cgImage: cgImage, toFaceBoundingBox: face.boundingBox) else {
            throw FaceVerificationError.noFaceDetected
        }

        let featurePrintRequest = VNGenerateImageFeaturePrintRequest()
        let cropHandler = VNImageRequestHandler(cgImage: croppedImage, options: [:])
        try cropHandler.perform([featurePrintRequest])

        guard let observation = featurePrintRequest.results?.first as? VNFeaturePrintObservation else {
            throw FaceVerificationError.featurePrintFailed
        }
        return observation
    }

    /// Vision's face bounding box is normalized with origin at bottom-left.
    private func crop(cgImage: CGImage, toFaceBoundingBox normalizedRect: CGRect) -> CGImage? {
        let width = CGFloat(cgImage.width)
        let height = CGFloat(cgImage.height)

        let pixelRect = CGRect(
            x: normalizedRect.origin.x * width,
            y: (1 - normalizedRect.origin.y - normalizedRect.height) * height,
            width: normalizedRect.width * width,
            height: normalizedRect.height * height
        )

        let padding = CGSize(width: pixelRect.width * 0.15, height: pixelRect.height * 0.15)
        let paddedRect = pixelRect.insetBy(dx: -padding.width, dy: -padding.height)
        let clampedRect = paddedRect.intersection(CGRect(x: 0, y: 0, width: width, height: height))

        guard !clampedRect.isEmpty else { return nil }
        return cgImage.cropping(to: clampedRect)
    }

    private func cgOrientation(from uiOrientation: UIImage.Orientation) -> CGImagePropertyOrientation {
        switch uiOrientation {
        case .up: return .up
        case .upMirrored: return .upMirrored
        case .down: return .down
        case .downMirrored: return .downMirrored
        case .left: return .left
        case .leftMirrored: return .leftMirrored
        case .right: return .right
        case .rightMirrored: return .rightMirrored
        @unknown default: return .up
        }
    }
}
