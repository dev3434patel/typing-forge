import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { exportHindiLayouts } from '../layouts/export';
import { KRUTI_ALT_CHART } from '../layouts/kruti-chart';

it('layouts/*.json match the layouts the engine runs', () => {
  for (const layout of exportHindiLayouts(KRUTI_ALT_CHART)) {
    const file = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../layouts', `${layout.id}.json`), 'utf8'));
    expect(file, layout.id).toEqual(JSON.parse(JSON.stringify(layout)));
  }
});
