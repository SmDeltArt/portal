import assert from "node:assert/strict";
import test from "node:test";
import RecordingManager from "../public/app/src/recording-manager.js";
import IframeRecorder from "../public/app/src/iframe-recorder.js";
import { readRecordingSelection } from "../public/app/src/recording-session.js";
import { createRecordingResult } from "../public/app/src/recording-format-resolver.js";

class TestStream {
    constructor(tracks = []) { this.tracks = tracks; }
    getVideoTracks() { return this.tracks.filter(track => track.kind === "video"); }
    getAudioTracks() { return this.tracks.filter(track => track.kind === "audio"); }
    addTrack(track) { this.tracks.push(track); }
}

for (const supported of ["mp4", "webm"]) {
    test(`both recorders compose the selected portrait size and save as actual ${supported}`, async t => {
        const videoTrack = { kind: "video", addEventListener() {} };
        const audioTrack = { kind: "audio" };
        const outputs = [];
        class FakeRecorder {
            static isTypeSupported(mimeType) { return mimeType.startsWith(`video/${supported}`); }
            constructor(stream, options) {
                this.stream = stream;
                this.mimeType = options.mimeType;
            }
        }
        const globals = {
            MediaRecorder: FakeRecorder,
            MediaStream: TestStream,
            requestAnimationFrame: () => 1,
            cancelAnimationFrame: () => {},
            document: {
                getElementById(id) {
                    return { value: { recordingSize: "1080x1350", frameRateSelect: "24", recordingFormat: "mp4" }[id] };
                },
                createElement(tag) {
                    if (tag === "video") return { videoWidth: 1920, videoHeight: 1080, async play() {}, pause() {}, remove() {} };
                    return {
                        getContext: () => ({ fillRect() {}, drawImage() {} }),
                        captureStream(frameRate) {
                            outputs.push([this.width, this.height, frameRate]);
                            return new TestStream([{ kind: "video", stop() {} }]);
                        },
                    };
                },
            },
        };
        for (const [key, value] of Object.entries(globals)) {
            const previous = Object.getOwnPropertyDescriptor(globalThis, key);
            Object.defineProperty(globalThis, key, { value, configurable: true });
            t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
        }

        const capture = new TestStream([videoTrack, audioTrack]);
        const selection = readRecordingSelection();
        const saved = [];
        const screen = Object.create(RecordingManager.prototype);
        screen.resetRecordingState = () => screen.recordingSession.cleanup();
        screen.updateRecordingStatus = () => {};
        screen.showRecordingComplete = (url, name, blob) => {
            URL.revokeObjectURL(url);
            saved.push([name, blob.type]);
        };
        await screen.configureVideoRecorder(capture, selection, {});
        assert.deepEqual(screen.mediaRecorder.stream.getAudioTracks(), [audioTrack]);
        screen.recordedChunks = [new Blob(["screen"])];
        screen.processRecording();

        const content = Object.create(IframeRecorder.prototype);
        content.addToActiveItemsOnly = () => {};
        content.updateStatus = () => {};
        await content.configureVideoRecorder(capture, selection);
        assert.deepEqual(content.mediaRecorder.stream.getAudioTracks(), [audioTrack]);
        content.recordedChunks = [new Blob(["content"])];
        content.saveIframeRecording();
        const { data: url, name, blob } = content.currentRecordingData;
        saved.push([name, blob.type]);
        URL.revokeObjectURL(url);
        content.recordingSession.cleanup();

        assert.deepEqual(outputs, [[1080, 1350, 24], [1080, 1350, 24]]);
        for (const [filename, mimeType] of saved) {
            assert.ok(filename.endsWith(`.${supported}`), filename);
            assert.equal(mimeType, `video/${supported}`);
        }
    });
}

test("the saved extension can come from the actual chunk when the recorder reports no MIME", () => {
    const result = createRecordingResult({ chunks: [new Blob(["data"], { type: "video/webm" })] });
    assert.equal(result.extension, "webm");
});
