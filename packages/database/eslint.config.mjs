import base from '@doctordm/config/eslint';

export default [...base, { ignores: ['src/generated/**', 'dist/**'] }];
