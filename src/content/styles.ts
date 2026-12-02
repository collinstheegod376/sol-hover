export const SHADOW_CARD_CSS = `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
  color: #E8F0F2;
  -webkit-font-smoothing: antialiased;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

.sp-card {
  width: 336px;
  background: #0C1116;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 14px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(20, 241, 149, 0.08);
  overflow: hidden;
  font-size: 12px;
  line-height: 1.4;
  color: #E8F0F2;
  animation: sp-in 120ms cubic-bezier(0.16, 1, 0.3, 1);
  user-select: text;
}

@keyframes sp-in {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.sp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.07);
  background: linear-gradient(180deg, rgba(20, 241, 149, 0.05) 0%, rgba(12, 17, 22, 0) 100%);
}

.sp-identity {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.sp-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #16222B;
  border: 1px solid rgba(255, 255, 255, 0.12);
  object-fit: cover;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 12px;
  color: #14F195;
}

.sp-title-wrap {
  min-width: 0;
}

.sp-symbol-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sp-symbol {
  font-size: 14px;
  font-weight: 700;
  color: #FFFFFF;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sp-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.08);
  color: #9FB0BA;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.sp-name {
  font-size: 11px;
  color: #8A9CA6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 165px;
}

.sp-safety-pill {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  padding: 3px 8px;
  border-radius: 999px;
  text-transform: uppercase;
  flex-shrink: 0;
  border: 1px solid transparent;
}

.sp-safety-safe {
  background: rgba(20, 241, 149, 0.13);
  color: #14F195;
  border-color: rgba(20, 241, 149, 0.3);
}

.sp-safety-caution {
  background: rgba(245, 183, 79, 0.14);
  color: #F5B74F;
  border-color: rgba(245, 183, 79, 0.32);
}

.sp-safety-danger {
  background: rgba(255, 92, 114, 0.14);
  color: #FF5C72;
  border-color: rgba(255, 92, 114, 0.35);
}

.sp-safety-unknown {
  background: rgba(138, 156, 166, 0.14);
  color: #9FB0BA;
  border-color: rgba(138, 156, 166, 0.25);
}

.sp-safety-loading {
  background: rgba(138, 156, 166, 0.14);
  color: #A9BAC3;
  border-color: rgba(138, 156, 166, 0.28);
  animation: sp-pulse 1.3s ease-in-out infinite;
}

@keyframes sp-pulse {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
}

.sp-body {
  padding: 11px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sp-price-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sp-price-main {
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.sp-price {
  font-size: 20px;
  font-weight: 700;
  color: #FFFFFF;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.02em;
}

.sp-change-badge {
  font-size: 11px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  padding: 2px 6px;
  border-radius: 5px;
}

.sp-pos {
  color: #14F195;
  background: rgba(20, 241, 149, 0.12);
}

.sp-neg {
  color: #FF5C72;
  background: rgba(255, 92, 114, 0.12);
}

.sp-flat {
  color: #8A9CA6;
  background: rgba(255, 255, 255, 0.06);
}

.sp-sparkline {
  width: 82px;
  height: 28px;
  flex-shrink: 0;
}

.sp-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.sp-metric {
  background: #121A21;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 8px;
  padding: 7px 8px;
}

.sp-metric-label {
  font-size: 10px;
  color: #7D909B;
  margin-bottom: 2px;
}

.sp-metric-value {
  font-size: 12.5px;
  font-weight: 600;
  color: #F0F6F8;
  font-variant-numeric: tabular-nums;
}

.sp-metric-sub {
  font-size: 10px;
  color: #7D909B;
  font-variant-numeric: tabular-nums;
  margin-top: 1px;
}

.sp-curve-pill {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(20, 241, 149, 0.12);
  color: #14F195;
  border: 1px solid rgba(20, 241, 149, 0.28);
  white-space: nowrap;
}

.sp-curve-wrap {
  display: flex;
  flex-direction: column;
  gap: 5px;
  background: #10171D;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 9px;
  padding: 8px 10px;
}

.sp-curve-labels {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 10.5px;
  color: #9FB0BA;
}

.sp-curve-pct {
  font-weight: 700;
  color: #14F195;
  font-variant-numeric: tabular-nums;
}

.sp-curve-track {
  height: 6px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.sp-curve-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #0FD482 0%, #14F195 100%);
  box-shadow: 0 0 8px rgba(20, 241, 149, 0.35);
  transition: width 240ms cubic-bezier(0.16, 1, 0.3, 1);
}

.sp-timeframes {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
}

.sp-tf {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 6px;
  padding: 4px 6px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.sp-tf-label {
  font-size: 9.5px;
  color: #6F828D;
  display: block;
}

.sp-tf-val {
  font-size: 11px;
  font-weight: 600;
}

.sp-text-pos { color: #14F195; }
.sp-text-neg { color: #FF5C72; }
.sp-text-flat { color: #8A9CA6; }

.sp-tx-bar-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sp-tx-labels {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #8A9CA6;
  font-variant-numeric: tabular-nums;
}

.sp-tx-bar {
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 92, 114, 0.45);
  overflow: hidden;
  display: flex;
}

.sp-tx-bar-buys {
  height: 100%;
  background: #14F195;
}

.sp-safety-box {
  background: #10171D;
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 9px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sp-safety-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
}

.sp-safety-loading-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sp-safety-loading-text {
  font-size: 10.5px;
  font-weight: 600;
  color: #8A9CA6;
  white-space: nowrap;
}

.sp-safety-skel {
  flex: 1;
  height: 8px;
  border-radius: 999px;
}

.sp-check-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.sp-chip {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sp-chip-ok {
  background: rgba(20, 241, 149, 0.1);
  color: #7DF5C2;
}

.sp-chip-warn {
  background: rgba(245, 183, 79, 0.14);
  color: #F5B74F;
}

.sp-chip-bad {
  background: rgba(255, 92, 114, 0.15);
  color: #FF7B8E;
}

.sp-chip-neutral {
  background: rgba(255, 255, 255, 0.07);
  color: #B4C4CC;
}

.sp-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.07);
  background: #090D11;
}

.sp-links {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: nowrap;
}

.sp-btn {
  appearance: none;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131C24;
  color: #DCE7EB;
  font-size: 10.5px;
  font-weight: 600;
  padding: 4px 7px;
  border-radius: 6px;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.sp-nodex-box {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.sp-nodex-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.sp-nodex-badge {
  font-size: 10.5px;
  font-weight: 600;
  color: #F5B74F;
  background: rgba(245, 183, 79, 0.12);
  border: 1px solid rgba(245, 183, 79, 0.25);
  padding: 2px 8px;
  border-radius: 6px;
}

.sp-btn:hover {
  background: #1A2732;
  border-color: rgba(20, 241, 149, 0.45);
  color: #FFFFFF;
}

.sp-btn-primary {
  background: rgba(20, 241, 149, 0.14);
  border-color: rgba(20, 241, 149, 0.35);
  color: #14F195;
}

.sp-btn-primary:hover {
  background: rgba(20, 241, 149, 0.24);
  color: #FFFFFF;
}

.sp-skeleton-wrap {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sp-skel {
  background: linear-gradient(90deg, #131B22 25%, #1B2731 50%, #131B22 75%);
  background-size: 200% 100%;
  animation: sp-shimmer 1.1s infinite linear;
  border-radius: 6px;
}

@keyframes sp-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.sp-brand-foot {
  font-size: 9.5px;
  color: #5C707B;
  font-weight: 600;
  letter-spacing: 0.03em;
}

.sp-wallet-bal {
  font-size: 21px;
  font-weight: 700;
  color: #FFFFFF;
  font-variant-numeric: tabular-nums;
}

.sp-wallet-usd {
  font-size: 12px;
  color: #8A9CA6;
  font-variant-numeric: tabular-nums;
}

.sp-error-msg {
  font-size: 11.5px;
  color: #A9BAC3;
  line-height: 1.45;
}
`;
