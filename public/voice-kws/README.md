# The listening model of voice points

These four files let the app hear "HEC add", "HEC give", "HEC yes" and the other command openings on the
teacher's device, in any voice, with no voice set-up. The app loads them from its own address
(`/voice-kws/`) and keeps them in the browser (cache `hec-voice-kws-v1`). Sound never leaves the device
until a phrase is heard.

| File | Bytes | What |
| --- | --- | --- |
| `encoder.int8.onnx` | 4,807,159 | `encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx` |
| `decoder.onnx` | 1,063,189 | `decoder-epoch-12-avg-2-chunk-16-left-64.onnx` |
| `joiner.int8.onnx` | 163,380 | `joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx` |
| `tokens.txt` | 5,006 | the model's 500 word pieces |

Source: the keyword-spotting model `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01` published by the
k2-fsa project (https://github.com/k2-fsa/sherpa-onnx, release tag `kws-models`). It is a streaming Zipformer
transducer with 3.3 million weights, trained with icefall on the GigaSpeech corpus. Licence: Apache-2.0.
The files are used unchanged; only their names are shorter.

It is a pretrained public model. It holds no recording and no voice data of any teacher or child of the
centre, which is why `.gitignore` makes an exception for it (voice data and model files otherwise never
enter the repository).

The code that runs it is `src/lib/voiceAward/kws/`. The exact byte counts above are in
`src/lib/voiceAward/kws/modelFiles.ts`; `scripts/pgtest/voice-phrase-spotter.test.mjs` fails when a file
and that list disagree. To change the model: replace the files, update the byte counts and
`KWS_MODEL_VERSION` there, and run that suite.
