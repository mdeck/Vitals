// Run with gjs -m test-nvidia.js. No extension install or settings writes.
// Only the GPU sensor runs. Simulate a pinned utilization reading.
import GLib from 'gi://GLib';
import {File} from './helpers/file.js';
import {Sensors} from './sensors.js';

const wait = ms => new Promise(done => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    done();
    return GLib.SOURCE_REMOVE;
}));
const root = '/sys/bus/pci/drivers/nvidia';
const devices = (await new File(root).list().catch(() => []))
    .filter(name => /^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7]$/i.test(name));
if (devices.length !== 1 || !GLib.find_program_in_path('nvidia-smi'))
    throw new Error('This test needs exactly one NVIDIA PCI GPU and nvidia-smi on PATH.');
const power = root + '/' + devices[0] + '/power/';
const read = key => new File(power + key).read();
const state = () => read('runtime_status');
if (await read('control') !== 'auto')
    throw new Error('Automatic runtime PM is off. This test does not apply.');
print('Waiting up to 60 seconds for suspend with the monitor off.');
for (let i = 0; i < 60 && await state() !== 'suspended'; i++) await wait(1000);
if (await state() !== 'suspended')
    throw new Error('Inconclusive: GPU stays awake without this test. Close GPU clients and retry.');

const settings = {
    connect: () => 1, disconnect: () => {},
    get_boolean: key => key === 'show-gpu',
    get_int: () => 5, get_string: () => '/',
};
const sensor = new Sensors(settings, {gpu: {}});
const pinned = new Set(['_gpu#1_utilization_']);
let readings = 0;
function record(label, value, type) {
    if (type === 'gpu#1' && label === 'Utilization' && Number.isFinite(value)) readings++;
}
async function run(label, ticks) {
    const initial = readings;
    const start = Number(await read('runtime_active_time'));
    const startSleep = Number(await read('runtime_suspended_time'));
    for (let i = 0; i < ticks; i++) {
        sensor.query(record, 5, pinned);
        await wait(5000);
    }
    const active = Number(await read('runtime_active_time')) - start;
    const suspended = Number(await read('runtime_suspended_time')) - startSleep;
    if (!Number.isFinite(active + suspended) || Math.min(active, suspended) < 0 || active + suspended === 0)
        throw new Error('Runtime counters unavailable or reset. Test inconclusive.');
    print(label + ': active_ms=' + active + ' suspended_ms=' + suspended +
        ' samples=' + (readings-initial) + ' end=' + await state());
}
try {
    // Bypass unrelated hardware discovery and GNOME stage hooks. Use the
    // normal query dispatch and pin filtering for the GPU itself.
    sensor._hardware_detected = true;
    sensor._reconfigureNvidiaSmiProcess();
    await sensor._nvidiaSetup;
    if (!sensor._nvidiaPowerPath) throw new Error('Runtime PM path unavailable. Test inconclusive.');
    print('Leave the GPU idle for 60 seconds.');
    await run('Idle', 12);
    if (ARGV.includes('--cycle')) {
        print('NOW start an app on the NVIDIA GPU. Keep it running until prompted (45 seconds).');
        await run('Workload', 9);
        print('Close the GPU app now. Monitoring continues for 90 seconds.');
        await run('Recovery', 18);
        if (await state() !== 'suspended') {
            sensor._terminateNvidiaSmiProcess();
            print('Still active. Checking another 60 seconds with sampling stopped.');
            await wait(60000);
            print('After monitoring stopped: ' + await state());
        }
    }
} finally {
    sensor.destroy();
}
