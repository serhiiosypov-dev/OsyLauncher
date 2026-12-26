(() => {
  const Real = Date;
  window.osySetupHour = 11;
  window.Date = class extends Real { getHours() { return window.osySetupHour; } getMinutes() { return 0; } };
})();
