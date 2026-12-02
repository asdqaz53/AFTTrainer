// 앱 데이터 읽기. 네트워크 API를 쓰는 유일한 앱 파일이며 같은 출처의 상대 경로만 읽는다 (X-05).
const DATA_FILES = {
  exercises: './src/data/exercises.json',
  programs: './src/data/programs.json',
  scoring: './src/data/aft-scoring.json',
  poses: './src/data/poses.json',
  skeleton: './src/data/skeleton.json',
  equipment: './src/data/equipment.json',
};

export async function loadAppData() {
  const entries = await Promise.all(Object.keys(DATA_FILES).map(async (k) => {
    const res = await fetch(DATA_FILES[k]);
    if (!res.ok) throw new Error(`${DATA_FILES[k]} 읽기 실패`);
    return [k, await res.json()];
  }));
  return Object.fromEntries(entries);
}

export async function loadBinary(path) {
  if (!/^\.\/sounds\/[\w-]+\.wav$/.test(path)) throw new Error('허용되지 않은 경로');
  const res = await fetch(path);
  return res.arrayBuffer();
}
