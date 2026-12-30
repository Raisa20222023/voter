import { createPortal } from 'react-dom';
import type { SlipProfile, VoterRecord } from '../types';
import { formatGenderBn, toBnDigits } from '../utils/bengali';
import { getSlipTheme } from '../utils/slipRenderer';
import { symbolImageUrl } from '../utils/symbols3d';

interface SlipPrintSheetProps {
  voters: VoterRecord[];
  profile: SlipProfile;
}

function chunkEight(voters: VoterRecord[]): VoterRecord[][] {
  const pages: VoterRecord[][] = [];
  for (let i = 0; i < voters.length; i += 8) {
    pages.push(voters.slice(i, i + 8));
  }
  return pages;
}

export function SlipPrintSheet({ voters, profile }: SlipPrintSheetProps) {
  if (!voters.length || typeof document === 'undefined') return null;

  const theme = getSlipTheme(profile.themeId);
  const pages = chunkEight(voters);
  const hasSidebar = Boolean(
    profile.candidateName || profile.photoDataUrl || profile.symbolId || profile.customSymbolDataUrl
  );

  return createPortal(
    <div id="sm-a4-print-root" className="sm-a4-print-root" aria-hidden="true">
      {pages.map((pageVoters, pageIdx) => {
        const isLastPage = pageIdx === pages.length - 1;
        return (
          <div
            key={`page-${pageIdx}`}
            className={`sm-a4-page ${isLastPage ? '' : 'sm-a4-page-break'}`}
          >
            {pageVoters.map((voter, slotIdx) => {
              const center = profile.customCenter.trim() || voter.pollingCenter;
              const booth = profile.boothInfo.trim() || voter.booth || '';
              const personal = [
                profile.showDob ? `জন্ম: ${voter.dob}` : '',
                `লিঙ্গ: ${formatGenderBn(voter)}`,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={`${voter.id}-${pageIdx}-${slotIdx}`}
                  className="sm-a4-slip-cell"
                  style={{ borderColor: theme.border }}
                >
                  {/* Header band */}
                  <div className="sm-a4-slip-header" style={{ backgroundColor: theme.primary }}>
                    <div className="sm-a4-slip-header-text">
                      <div className="sm-a4-slip-title">
                        {profile.electionTitle || 'ভোটার তথ্য স্লিপ'}
                      </div>
                      <div className="sm-a4-slip-loc">
                        {voter.union} · ওয়ার্ড {toBnDigits(voter.ward)}
                        {voter.upazila ? ` · ${voter.upazila}` : ''}
                      </div>
                    </div>
                    <div className="sm-a4-slip-serial">
                      <div className="sm-a4-slip-serial-label">ক্রমিক নং</div>
                      <div className="sm-a4-slip-serial-num">{toBnDigits(voter.serial)}</div>
                    </div>
                  </div>

                  {/* Middle body: left details + optional right candidate/symbol panel */}
                  <div className="sm-a4-slip-body">
                    <div className="sm-a4-slip-main">
                      {/* Voter name highlight */}
                      <div className="sm-a4-name-box" style={{ backgroundColor: theme.lightBg }}>
                        <div className="sm-a4-name-label" style={{ color: theme.accent }}>
                          ভোটারের নাম
                        </div>
                        <div className="sm-a4-name-val">{voter.name}</div>
                      </div>

                      {/* Info rows */}
                      <div className="sm-a4-rows">
                        <div className="sm-a4-row">
                          <span className="sm-a4-row-k">পিতা:</span>
                          <span className="sm-a4-row-v">{voter.father}</span>
                        </div>
                        <div className="sm-a4-row">
                          <span className="sm-a4-row-k">মাতা:</span>
                          <span className="sm-a4-row-v">{voter.mother}</span>
                        </div>
                        {profile.showVoterNo && (
                          <div className="sm-a4-row">
                            <span className="sm-a4-row-k">ভোটার নং:</span>
                            <span className="sm-a4-row-v sm-a4-mono">{voter.voterNo}</span>
                          </div>
                        )}
                        <div className="sm-a4-row">
                          <span className="sm-a4-row-k">তথ্য:</span>
                          <span className="sm-a4-row-v">{personal}</span>
                        </div>
                        {profile.showAddress && (
                          <div className="sm-a4-row">
                            <span className="sm-a4-row-k">ঠিকানা:</span>
                            <span className="sm-a4-row-v sm-a4-clamp-2">{voter.address || voter.area}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {hasSidebar && (
                      <div
                        className="sm-a4-sidebar"
                        style={{ borderColor: theme.border, backgroundColor: '#fafdfc' }}
                      >
                        {profile.photoDataUrl && (
                          <img
                            src={profile.photoDataUrl}
                            alt=""
                            className="sm-a4-photo"
                            style={{ borderColor: theme.accent }}
                          />
                        )}
                        <div
                          className="sm-a4-symbol-ring"
                          style={{ backgroundColor: theme.lightBg, borderColor: theme.border }}
                        >
                          {profile.symbolId === 'custom' && profile.customSymbolDataUrl ? (
                            <img src={profile.customSymbolDataUrl} alt="" className="sm-a4-symbol-img" />
                          ) : (
                            <img
                              src={symbolImageUrl(profile.symbolId)}
                              alt=""
                              className="sm-a4-symbol-img"
                            />
                          )}
                        </div>
                        {profile.symbolLabel && (
                          <div className="sm-a4-symbol-label" style={{ color: theme.accent }}>
                            {profile.symbolLabel}
                          </div>
                        )}
                        {profile.candidateName && (
                          <div className="sm-a4-cand-name">{profile.candidateName}</div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Polling center box */}
                  <div
                    className="sm-a4-center-box"
                    style={{ backgroundColor: theme.lightBg, borderColor: theme.border }}
                  >
                    <div className="sm-a4-center-main">
                      <div className="sm-a4-center-label" style={{ color: theme.primary }}>
                        ভোটকেন্দ্র
                      </div>
                      <div className="sm-a4-center-val">{center}</div>
                    </div>
                    <div className="sm-a4-center-meta">
                      {voter.postcode && (
                        <div className="sm-a4-postcode">কোড: {toBnDigits(voter.postcode)}</div>
                      )}
                      {booth && (
                        <div className="sm-a4-booth" style={{ color: theme.accent }}>
                          {booth}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer */}
                  <div className="sm-a4-footer">
                    ভোটকেন্দ্রে যাওয়ার সময় এই স্লিপ ও জাতীয় পরিচয়পত্র সাথে রাখুন।
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>,
    document.body
  );
}
