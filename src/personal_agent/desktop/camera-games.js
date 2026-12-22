(() => {
  const dialog = $('#camera-games-dialog');
  const video = $('#camera-games-video');
  const canvas = $('#camera-games-canvas');
  const ctx = canvas.getContext('2d');
  const status = $('#camera-games-status');
  const colorRow = $('#camera-games-colors');
  const bgButton = $('#camera-games-background');
  const clothingInput = $('#camera-games-clothing-input');
  const snapshotButton = $('#camera-games-snapshot');
  const recordButton = $('#camera-games-record');
  const gameSelect = $('#camera-games-select');
  const MAX_RECORDING_MS = 30000;

  let stream = null;
  let game = '', color = 'qizil', hasBackground = false, clothingName = '';
  let loopTimer = null, busy = false;
  let recorder = null, chunks = [], recordingTimer = null;

  function visible() {
    return dialog.open && !document.hidden;
  }

  async function ensureCamera() {
    if (stream) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent = 'Bu oyna kamerani qo‘llamaydi. uz0’ni yangilab, qayta urinib ko‘ring.';
      return false;
    }
    status.textContent = 'Kameraga ruxsat so‘ralmoqda…';
    const timeout = new Promise((_, reject) => setTimeout(
      () => reject(new Error('Kamera ruxsati 10 soniyada javob bermadi. Windows sozlamalarida '
        + 'Kamera → uz0 (yoki Desktop apps) ruxsatini tekshiring, so‘ng uz0’ni qayta ishga tushiring.')), 10000));
    try {
      stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480}, audio: false}),
        timeout,
      ]);
      video.srcObject = stream;
      await video.play();
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      return true;
    } catch (error) {
      const reason = error.name === 'NotFoundError' ? 'Kamera topilmadi.'
        : error.name === 'NotAllowedError' ? 'Kameraga ruxsat berilmadi. Windows sozlamalarida kamera ruxsatini tekshiring.'
        : error.message;
      status.textContent = 'Kamera ulanmadi: ' + reason;
      return false;
    }
  }

  function stopCamera() {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
  }

  function grabFrameBase64(quality = 0.8) {
    const capture = document.createElement('canvas');
    capture.width = canvas.width;
    capture.height = canvas.height;
    capture.getContext('2d').drawImage(video, 0, 0, capture.width, capture.height);
    return capture.toDataURL('image/jpeg', quality).split(',')[1];
  }

  function render(state) {
    game = state.game || '';
    color = state.color || color;
    hasBackground = !!state.has_background;
    clothingName = state.clothing || '';
    gameSelect.value = game;
    colorRow.hidden = game !== 'cloak';
    for (const button of colorRow.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.color === color));
    }
    bgButton.hidden = game !== 'cloak';
    bgButton.textContent = hasBackground ? 'Fonni qayta olish' : 'Fonni suratga olish';
    $('#camera-games-clothing-row').hidden = game !== 'clothing';
    $('#camera-games-clothing-name').textContent = clothingName ? 'Tanlangan: ' + clothingName : 'Kiyim rasmi tanlanmagan';
  }

  async function loop() {
    if (!visible() || busy || !stream) return;
    busy = true;
    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      if (game) {
        const raw = canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
        const result = await rpc('camera-games-process', {jpeg: raw});
        const image = new Image();
        await new Promise(resolve => {
          image.onload = resolve;
          image.src = 'data:image/jpeg;base64,' + result.jpeg;
        });
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      status.textContent = game === 'cloak' ? (hasBackground ? 'Ko‘rinmas plash ishlayapti' : 'Avval fonni suratga oling')
        : game === 'clothing' ? (clothingName ? 'Virtual kiyim ishlayapti' : 'Kiyim rasmini tanlang')
        : 'O‘yin tanlanmagan — oddiy kamera';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
    }
  }

  async function open() {
    if (!dialog.open) dialog.showModal();
    // Start the camera even if the game engine reports a problem, so the user sees the picture and the error.
    try { render(await rpc('camera-games-status')); }
    catch (error) { status.textContent = error.message; }
    if (await ensureCamera()) loopTimer = loopTimer || setInterval(loop, 180);
  }

  function close() {
    dialog.close();
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
    stopCamera();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }

  gameSelect.addEventListener('change', async () => {
    try { render(await rpc('camera-games-select', {game: gameSelect.value})); }
    catch (error) { toast(error.message, true); }
  });

  colorRow.addEventListener('click', async event => {
    const button = event.target.closest('button[data-color]');
    if (!button) return;
    try { render(await rpc('camera-games-color', {color: button.dataset.color})); }
    catch (error) { toast(error.message, true); }
  });

  bgButton.addEventListener('click', async () => {
    if (!stream) return;
    bgButton.disabled = true;
    try { render(await rpc('camera-games-background', {jpeg: grabFrameBase64()})); }
    catch (error) { toast(error.message, true); }
    finally { bgButton.disabled = false; }
  });

  clothingInput.addEventListener('change', async () => {
    const file = clothingInput.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('PNG yoki shaffof rasm tanlang.', true); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try { render(await rpc('camera-games-clothing', {name: file.name, image: reader.result.split(',')[1]})); }
      catch (error) { toast(error.message, true); }
    };
    reader.readAsDataURL(file);
  });

  snapshotButton.addEventListener('click', async () => {
    try {
      const jpeg = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
      const result = await rpc('camera-games-snapshot', {jpeg});
      toast('Rasm saqlandi: ' + result.path);
    } catch (error) { toast(error.message, true); }
  });

  function setRecordingUi(active) {
    recordButton.textContent = active ? 'Yozishni to‘xtatish' : 'Video yozib olish';
    recordButton.setAttribute('aria-pressed', String(active));
  }

  recordButton.addEventListener('click', () => {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (!canvas.captureStream) { toast('Bu brauzer video yozishni qo‘llamaydi.', true); return; }
    chunks = [];
    recorder = new MediaRecorder(canvas.captureStream(25), {mimeType: 'video/webm'});
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = async () => {
      setRecordingUi(false);
      clearTimeout(recordingTimer);
      const blob = new Blob(chunks, {type: 'video/webm'});
      const reader = new FileReader();
      reader.onload = async () => {
        recordButton.disabled = true;
        status.textContent = 'Video MP4 ga aylantirilmoqda…';
        try {
          const result = await rpc('camera-games-recording', {webm: reader.result.split(',')[1]});
          toast('Video saqlandi: ' + result.path);
        } catch (error) { toast(error.message, true); }
        finally { recordButton.disabled = false; }
      };
      reader.readAsDataURL(blob);
    };
    recorder.start();
    setRecordingUi(true);
    recordingTimer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, MAX_RECORDING_MS);
  });

  $('#camera-games-jump').addEventListener('click', open);
  $('#camera-games-close').addEventListener('click', close);
  dialog.addEventListener('close', close);
})();
