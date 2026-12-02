import React, { useState, useEffect } from 'react';
import { Modal } from '../../../components/common/Modal';
import { Button } from '../../../components/common/Button';
import { parseIpoVoiceCommand } from '../services/ipoVoiceParser';
import { ipoService } from '../services/ipoService';
import type { VoiceCommandParseResult } from '../types/ipo.types';
import { useSpeechToText } from '../../../hooks/useSpeechToText';
import { getTodayDateString, addDaysToDate, formatRupees } from '../utils/formatIpo';
import toast from 'react-hot-toast';

interface VoiceCommandModalProps {
  isOpen: boolean;
  onClose: () => void;
  onActionComplete: () => void;
}

const EXAMPLE_INTENTS = [
  "Applied Tata IPO from Mom's Groww for 15000",
  "Tata IPO not allotted in Dad's account",
  "How much money is blocked right now?",
  "Which accounts have free balance?"
];

export const VoiceCommandModal: React.FC<VoiceCommandModalProps> = ({
  isOpen,
  onClose,
  onActionComplete
}) => {
  const [transcript, setTranscript] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [parseResult, setParseResult] = useState<VoiceCommandParseResult | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  // Hook into browser speech recognition
  const { isSupported, isListening, start, stop, reset } = useSpeechToText({
    text: transcript,
    setText: setTranscript
  });

  useEffect(() => {
    if (isOpen) {
      setTranscript('');
      setParseResult(null);
      if (isSupported) {
        try {
          start();
        } catch {
          // ignore autostart restrictions
        }
      }
    } else {
      stop();
      reset();
    }
  }, [isOpen, isSupported, start, stop, reset]);

  const handleRunCommand = async (textToParse: string) => {
    stop();
    setIsProcessing(true);
    try {
      const result = await parseIpoVoiceCommand(textToParse);
      setParseResult(result);
    } catch (err: any) {
      console.warn('Voice command parse error:', err);
      toast.error('Could not process voice command');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!parseResult || !parseResult.payload) return;
    setIsConfirming(true);

    try {
      const { intent, payload } = parseResult;

      if (intent === 'apply_ipo' && payload.ipoName && payload.accountId) {
        const todayStr = getTodayDateString();
        await ipoService.applyIpo({
          ipoName: payload.ipoName,
          accountIds: [payload.accountId],
          amountPerAccount: payload.amount || 15000,
          lots: 1,
          appliedDate: todayStr,
          allotmentDate: addDaysToDate(todayStr, 3),
          refundDate: addDaysToDate(todayStr, 4)
        });
        toast.success(`Application created for ${payload.ipoName}!`);
        onActionComplete();
        onClose();
      } else if (intent === 'update_result' && payload.accountId && payload.status) {
        // Find application for this account
        const apps = await ipoService.getApplications('applied');
        const targetApp = apps.find((a) => a.accountId === payload.accountId);

        if (targetApp) {
          await ipoService.updateApplicationStatus(targetApp.id, payload.status);
          toast.success(`Result updated to ${payload.status === 'allotted' ? 'Allotted' : 'Not Allotted'}!`);
          onActionComplete();
          onClose();
        } else {
          toast.error('No pending application found matching this account');
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'Action failed');
    } finally {
      setIsConfirming(false);
    }
  };

  const handleEdit = () => {
    // Allows user to edit the parsed transcript or intent
    setParseResult(null);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="IPO Voice Command">
      <div className="voice-command-overlay">
        {/* Pulsing Mic visualizer */}
        <div
          className="voice-mic-wave"
          style={{
            backgroundColor: isListening ? 'var(--color-primary)' : 'var(--color-surface-container-high)',
            color: isListening ? '#ffffff' : 'var(--color-primary)'
          }}
          onClick={isListening ? stop : start}
          role="button"
          tabIndex={0}
          title={isListening ? 'Tap to stop listening' : 'Tap to start speaking'}
        >
          <span className="material-symbols-outlined" style={{ fontSize: '32px' }}>
            {isListening ? 'mic' : 'mic_none'}
          </span>
        </div>

        <p style={{ fontSize: '13px', color: 'var(--color-on-surface-variant)', marginBottom: '12px' }}>
          {isListening ? 'Listening for IPO command...' : 'Tap mic to speak or choose a quick example below:'}
        </p>

        {/* Live transcript input/display */}
        <div className="voice-transcript-box">
          <input
            type="text"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="e.g. Applied Tata IPO from Mom's Groww for 15000"
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              textAlign: 'center',
              fontFamily: 'inherit',
              fontSize: 'inherit',
              fontWeight: 'inherit',
              color: 'inherit',
              outline: 'none'
            }}
          />
        </div>

        {transcript && !parseResult && (
          <Button
            variant="primary"
            onClick={() => handleRunCommand(transcript)}
            disabled={isProcessing}
            style={{ width: '100%', marginBottom: '1rem' }}
            icon="auto_awesome"
          >
            {isProcessing ? 'Processing...' : 'Process Command'}
          </Button>
        )}

        {/* Query Answer Card */}
        {parseResult && parseResult.queryAnswer && (
          <div className="voice-answer-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', color: 'var(--color-primary)' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
                smart_toy
              </span>
              <strong>Answer</strong>
            </div>
            <p>{parseResult.queryAnswer}</p>
          </div>
        )}

        {/* Confirmation Card for Intent Actions */}
        {parseResult && parseResult.confirmationMessage && (
          <div
            style={{
              background: 'var(--color-surface)',
              border: '1.5px solid var(--color-primary)',
              borderRadius: 'var(--radius-xl)',
              padding: '1.25rem',
              width: '100%',
              marginBottom: '1rem',
              textAlign: 'left',
              boxShadow: 'var(--shadow-md)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span className="material-symbols-outlined" style={{ color: 'var(--color-primary)' }}>
                psychology
              </span>
              <span style={{ fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: 'var(--color-primary)' }}>
                Confirmation
              </span>
            </div>

            <p style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-on-surface)', marginBottom: '12px' }}>
              {parseResult.confirmationMessage}
            </p>

            <div style={{ display: 'flex', gap: '8px' }}>
              {parseResult.payload ? (
                <>
                  <Button
                    variant="primary"
                    style={{ flex: 1.5 }}
                    onClick={handleConfirmAction}
                    disabled={isConfirming}
                    icon="check"
                  >
                    {isConfirming ? 'Confirming...' : 'Confirm'}
                  </Button>
                  <Button
                    variant="outline"
                    style={{ flex: 1 }}
                    onClick={handleEdit}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="text"
                    style={{ flex: 1 }}
                    onClick={() => setParseResult(null)}
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  style={{ width: '100%' }}
                  onClick={() => setParseResult(null)}
                >
                  Dismiss
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Example chips for testing */}
        <div className="voice-chips-container">
          <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-on-surface-muted)', textAlign: 'left' }}>
            Quick Test Intents:
          </span>
          {EXAMPLE_INTENTS.map((intent) => (
            <button
              key={intent}
              type="button"
              className="voice-example-chip"
              onClick={() => {
                setTranscript(intent);
                handleRunCommand(intent);
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '14px', verticalAlign: 'middle', marginRight: '6px' }}>
                play_arrow
              </span>
              "{intent}"
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};
