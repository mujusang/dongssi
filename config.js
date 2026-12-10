/* ═══════════════════════════════════════════════════════════════════════
   config.js — 앞문이 부를 주방(서울 Edge Function) 주소

   · 공개 주소만 적습니다. Supabase 키·토큰은 절대 넣지 않습니다.
   · 함수는 verify_jwt = false 라서 키 없이 호출됩니다.
   · 로컬에서는 같은 오리진의 모의 서버(_tests/dev_server.mjs)로,
     배포 후에는 서울 함수로 자동으로 갑니다.
   · 미리보기에서 다른 주소를 쓰려면 ?api=https://... 로 덮어쓸 수 있습니다.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  var FN = 'https://tygoqtirwodclwdnyfaw.supabase.co/functions/v1/dongssi';
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var override = new URLSearchParams(location.search).get('api');
  window.DONGSSI_CFG = {
    url: override || (local ? '/functions/v1/dongssi' : FN)
  };
})();
