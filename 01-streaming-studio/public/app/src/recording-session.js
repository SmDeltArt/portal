import { createMediaRecorderWithFormat } from "./recording-format-resolver.js";
import { createPresetRecordingStream } from "./recording-preset-compositor.js";

export function readRecordingSelection(documentRef = document) {
    const value = documentRef.getElementById("recordingSize")?.value;
    const match = /^(\d+)x(\d+)$/.exec(value ?? "");
    return {
        width: match ? Number(match[1]) : 0,
        height: match ? Number(match[2]) : 0,
        frameRate: Number(documentRef.getElementById("frameRateSelect")?.value) || 30,
        requestedFormat: documentRef.getElementById("recordingFormat")?.value || "webm",
    };
}

export async function prepareRecordingSession(source, selection, bitrates) {
    const output = await createPresetRecordingStream(source, selection);
    try {
        const recorder = createMediaRecorderWithFormat(output.stream, { ...selection, ...bitrates });
        return { ...recorder, stream: output.stream, cleanup: output.cleanup };
    } catch (error) {
        output.cleanup();
        throw error;
    }
}
