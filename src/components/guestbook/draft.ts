export const untouched = (form: HTMLFormElement) => [...new FormData(form).values()].every((v) => v === '');
