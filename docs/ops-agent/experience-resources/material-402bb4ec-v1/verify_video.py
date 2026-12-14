"""Local video delivery check for the explicit 15s 720p H264/AAC example."""
import json
import pathlib
import subprocess
import sys


def verify(path):
    path = pathlib.Path(path).resolve(strict=True)
    if not path.is_file():
        raise ValueError('expected a local file')
    probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries',
                            'stream=codec_type,codec_name,width,height:format=duration,size',
                            '-of', 'json', str(path)], check=True, capture_output=True, timeout=60)
    data = json.loads(probe.stdout)
    videos = [s for s in data['streams'] if s['codec_type'] == 'video']
    audios = [s for s in data['streams'] if s['codec_type'] == 'audio']
    duration = float(data['format']['duration'])
    decode = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-xerror',
                             '-i', str(path), '-map', '0:v:0', '-map', '0:a?',
                             '-f', 'null', '-'], capture_output=True, timeout=120)
    checks = {'video_h264': len(videos) == 1 and videos[0]['codec_name'] == 'h264',
              'size_1280x720': len(videos) == 1 and (videos[0]['width'], videos[0]['height']) == (1280, 720),
              'audio_aac': len(audios) == 1 and audios[0]['codec_name'] == 'aac',
              'duration_15s': abs(duration - 15) <= 0.1,
              'full_decode': decode.returncode == 0}
    return {'duration_seconds': duration, 'bytes': int(data['format']['size']),
            'checks': checks, 'passed': all(checks.values()),
            'manual_player_check': 'not performed'}


if __name__ == '__main__':
    try:
        result = verify(sys.argv[1])
        print(json.dumps(result, indent=2))
        sys.exit(0 if result['passed'] else 1)
    except (IndexError, KeyError, ValueError, OSError, subprocess.SubprocessError):
        print('Unable to inspect local video', file=sys.stderr)
        sys.exit(2)
