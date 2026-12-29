import assertPublicConfig from '../plugins/assertPublicConfig';
it('rejects server credentials before bundling without printing their values',()=>{
  expect(()=>assertPublicConfig({EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_demo'})).not.toThrow();
  expect(()=>assertPublicConfig({EXPO_PUBLIC_TEST:'sb_secret_example'})).toThrow('EXPO_PUBLIC_TEST');
  expect(()=>assertPublicConfig({EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'not-public'})).toThrow('publishable');
});
