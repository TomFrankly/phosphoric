// palette-data: the bench's stand-in picture (a picture, not UI)
/** A picture drawn in the page itself (an SVG `data:` address, 800 × 450), so a run loads nothing. */
export const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><rect width="800" height="450" fill="#9db4c0"/><circle cx="400" cy="225" r="120" fill="#5c6b73"/></svg>')}`;
