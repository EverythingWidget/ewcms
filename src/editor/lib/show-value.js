export const showValue = (text) => (el) => {
  if (document.activeElement !== el && el.value !== text) el.value = text;
};
