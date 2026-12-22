export const authStyles = `
  .auth-page {
    min-height: 100vh;
    display: grid;
    place-items: center;
    background:
      linear-gradient(135deg, rgba(15, 23, 42, .62), rgba(23, 45, 78, .58)),
      url('/auth-bg.jpg') center / cover no-repeat fixed;
    padding: 28px 18px;
  }
  .auth-card {
    background: rgba(255, 255, 255, .98);
    border: 1px solid rgba(215, 222, 232, .9);
    border-radius: 6px;
    padding: 0;
    width: 100%;
    max-width: 420px;
    overflow: visible;
    box-shadow: 0 24px 60px rgba(8, 15, 30, .42);
  }
  .auth-card.kyc-card { max-width: 780px; }
  .auth-header {
    padding: 20px 28px 16px;
    background: #f8fafc;
    border-bottom: 1px solid #dfe5ec;
    border-radius: 6px 6px 0 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .auth-body {
    padding: 22px 28px 26px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .auth-brand { display: inline-flex; align-items: center; gap: 8px; color: #172033; text-decoration: none; font-size: 15px; font-weight: 800; letter-spacing: -.02em; }
  .auth-header h1 { margin: 0; font-size: 24px; }
  .auth-header .sub { margin: 0; color: #64748b; font-size: 13px; }
  .auth-card input, .auth-card select { width: 100%; min-width: 0; }
  .auth-card .btn { padding: 10px 18px; }
  .auth-card:not(.kyc-card) .btn { width: 100%; }
  .top-line { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
`;
