# Help test Vitals #442 on a hybrid laptop

This checks whether [the patched reader](https://github.com/mdeck/Vitals/commit/b39c10471a1122dd9ae7a2c60fa41a1fad778f7a) leaves a suspended NVIDIA GPU alone and resumes readings when another application wakes it. It runs the sensor code in GJS with simulated settings for a pinned utilization reading. It does not install an extension, change power settings or test the GNOME panel itself.

## Before starting

Use Linux with one NVIDIA GPU, automatic PCI runtime power management, curl, tar, GJS and nvidia-smi installed. An integrated GPU is fine. **Temporarily turn off Vitals** in the Extensions app and close other GPU monitors and NVIDIA workloads. Disconnect external monitors driven by NVIDIA if possible. Avoid running nvidia-smi to check power state during the test, since that can wake the GPU.

## Quick check

Review [the test script](https://github.com/mdeck/Vitals/blob/06e14406ae71a3d5abcb5256c3459472bfccb71b/test-nvidia.js) and run these commands as your normal user in Bash. No sudo or logout required.

```bash
work=$(mktemp -d) &&
cd "$work" &&
curl -fsSL https://codeload.github.com/mdeck/Vitals/tar.gz/06e14406ae71a3d5abcb5256c3459472bfccb71b -o Vitals.tar.gz &&
tar -xzf Vitals.tar.gz --strip-components=1 &&
gjs -m test-nvidia.js
```

An optional GTop typelib warning is harmless for this GPU-only test. The test waits up to a minute for the GPU to suspend before starting the reader. If it stays active before monitoring begins, the result is inconclusive. Otherwise leave the laptop awake and the GPU idle for another 60 seconds.

Expected output is `Idle: active_ms=0 suspended_ms=60000 samples=0 end=suspended`. The suspended time can differ slightly from 60000 ms. A nonzero active time can also come from other applications. Please report it even if the GPU ended suspended.

## Optional wake and recovery test

In the same directory run `gjs -m test-nvidia.js --cycle`. Wait for **NOW**, launch a familiar app using the dedicated GPU, keep it busy for 45 seconds, then quit the app when prompted. Allow another 90 seconds for recovery.

- **Workload** should have nonzero samples. Zero samples may mean the app used the integrated GPU or utilization was unavailable.
- **Recovery** should end suspended. Some active time while the app closes is expected. If it stays active, the script automatically stops polling and checks again after 60 seconds. Please include that line too.

## Finish and report

Re-enable Vitals if it was on before. To find the temporary folder, run `echo "$work"` in the same terminal. You can delete it after testing. If you stopped early with Ctrl+C, restore Vitals just the same.

Please paste the Idle, Workload and Recovery lines you got, plus GPU model, NVIDIA driver version, distro and whether an external display was connected. Include any error messages after checking for personal paths. No full logs or serial numbers needed. These counters measure time active, not watts.

## Optional developer checks without a GPU

From the extracted directory, run `bash tools/nvidia/check.sh`. It uses temporary files and a stand-in nvidia-smi. To include a stalled child process and retry test, run `TEST_HANG=1 bash tools/nvidia/check.sh` and allow an extra 30 seconds.
