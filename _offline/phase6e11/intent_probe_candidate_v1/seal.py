"""Create-only local inventory; no network, Git mutation or execution approval."""
import argparse
import pathlib
from probe import FILES, PREFIX, encode, sha

HERE = pathlib.Path(__file__).resolve().parent


def manifest(root):
    return {'format': 'intent-only-sources-v1', 'files': {name: sha((root / name).read_bytes()) for name in FILES}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=pathlib.Path, required=True)
    args = parser.parse_args()
    need_root = HERE.resolve()
    if args.output.resolve().parent != need_root:
        parser.error('output must be inside own candidate directory')
    raw = encode(manifest(HERE.parents[2]))
    with args.output.open('xb') as f:
        f.write(raw)
    print(sha(raw))
