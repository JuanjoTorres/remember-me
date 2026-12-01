# Assets shipped with the API

`face_detection_yunet_2023mar.onnx` is the YuNet face detector from the OpenCV Model Zoo
(<https://github.com/opencv/opencv_zoo>, `models/face_detection_yunet`), MIT licence, unchanged.
SHA-256: `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4`.

It finds where the faces of a photo are; it does not recognise anyone. It is read by
`apps/api/src/modules/media/face-detector.ts` and copied into the API image by `apps/api/Dockerfile`.
