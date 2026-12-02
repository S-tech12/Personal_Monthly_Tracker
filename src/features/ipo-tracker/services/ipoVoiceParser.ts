import type { VoiceCommandParseResult, IpoStatus } from '../types/ipo.types';
import { ipoService } from './ipoService';
import { formatRupees } from '../utils/formatIpo';

/**
 * Mock Natural Language Parser for IPO Voice Commands
 * 
 * TODO: Replace this mock regex/rule-based parser with Gemini function calling 
 * via backend route (e.g. POST /api/ipo/voice-command or gemini-1.5-flash / Gemini Live).
 */
export async function parseIpoVoiceCommand(transcript: string): Promise<VoiceCommandParseResult> {
  const normalized = transcript.trim().toLowerCase();
  const accounts = await ipoService.getAccounts();

  // 1. Query: "How much money is blocked right now?" or "blocked balance"
  if (
    normalized.includes('how much') && normalized.includes('blocked') ||
    normalized.includes('money is blocked') ||
    normalized.includes('total blocked')
  ) {
    const stats = await ipoService.getSummaryStats();
    return {
      intent: 'query_blocked',
      rawTranscript: transcript,
      queryAnswer: `Currently ${formatRupees(stats.totalBlocked)} is blocked across ${stats.activeApplicationsCount} active IPO application(s). Your free balance across all accounts is ${formatRupees(stats.totalFree)}.`
    };
  }

  // 2. Query: "Which accounts have free balance?" or "free balance"
  if (
    normalized.includes('free balance') ||
    normalized.includes('which accounts have') ||
    normalized.includes('available balance')
  ) {
    const accountsWithFree = accounts.filter((a) => a.freeAmount > 0);
    const details = accountsWithFree
      .map((a) => `${a.nickname}: ${formatRupees(a.freeAmount)} free`)
      .join(', ');

    return {
      intent: 'query_free_balance',
      rawTranscript: transcript,
      queryAnswer: accountsWithFree.length > 0
        ? `Here are your accounts with free balance: ${details}.`
        : 'None of your accounts currently have free balance available.'
    };
  }

  // 3. Command: "Tata IPO not allotted in Dad's account" / "allotted in Dad's account"
  if (
    normalized.includes('not allotted') ||
    normalized.includes('unallotted') ||
    normalized.includes('allotted')
  ) {
    const isNotAllotted = normalized.includes('not allotted') || normalized.includes('unallotted');
    const targetStatus: IpoStatus = isNotAllotted ? 'not_allotted' : 'allotted';

    // Find account match (e.g. Dad, Mom, Self, Zerodha, Groww)
    const matchedAccount = accounts.find((a) => {
      const lowerNick = a.nickname.toLowerCase();
      const lowerBroker = a.brokerName.toLowerCase();
      return (
        normalized.includes(lowerNick) ||
        normalized.includes(lowerBroker) ||
        (normalized.includes('dad') && lowerNick.includes('dad')) ||
        (normalized.includes('mom') && lowerNick.includes('mom')) ||
        (normalized.includes('wife') && lowerNick.includes('wife')) ||
        (normalized.includes('brother') && lowerNick.includes('brother')) ||
        (normalized.includes('self') && lowerNick.includes('self'))
      );
    }) || accounts[0];

    // Extract IPO Name heuristic
    let ipoName = 'Tata Capital IPO';
    if (normalized.includes('waaree')) ipoName = 'Waaree Energies IPO';
    else if (normalized.includes('swiggy')) ipoName = 'Swiggy IPO';
    else if (normalized.includes('ntpc')) ipoName = 'NTPC Green Energy IPO';
    else if (normalized.includes('tata')) ipoName = 'Tata Capital IPO';

    const statusText = isNotAllotted ? 'Not Allotted' : 'Allotted';

    return {
      intent: 'update_result',
      rawTranscript: transcript,
      confirmationMessage: `I understood: ${ipoName} marked as "${statusText}" for ${matchedAccount.nickname}. Confirm update?`,
      payload: {
        ipoName,
        accountId: matchedAccount.id,
        accountNickname: matchedAccount.nickname,
        status: targetStatus
      }
    };
  }

  // 4. Command: "Applied Tata IPO from Mom's Groww for 15000" / "Apply IPO ..."
  if (
    normalized.includes('apply') ||
    normalized.includes('applied') ||
    normalized.includes('ipo from')
  ) {
    // Extract amount
    let amount = 15000;
    const amountMatch = normalized.match(/(\d+[\d,]*)/);
    if (amountMatch) {
      const parsedAmount = parseInt(amountMatch[1].replace(/,/g, ''), 10);
      if (parsedAmount > 500) amount = parsedAmount;
    }

    // Match account
    const matchedAccount = accounts.find((a) => {
      const lowerNick = a.nickname.toLowerCase();
      const lowerBroker = a.brokerName.toLowerCase();
      return (
        normalized.includes(lowerNick) ||
        normalized.includes(lowerBroker) ||
        (normalized.includes('mom') && lowerNick.includes('mom')) ||
        (normalized.includes('dad') && lowerNick.includes('dad')) ||
        (normalized.includes('groww') && (lowerNick.includes('groww') || lowerBroker.includes('groww'))) ||
        (normalized.includes('zerodha') && (lowerNick.includes('zerodha') || lowerBroker.includes('zerodha'))) ||
        (normalized.includes('angel') && (lowerNick.includes('angel') || lowerBroker.includes('angel'))) ||
        (normalized.includes('hdfc') && (lowerNick.includes('hdfc') || lowerBroker.includes('hdfc')))
      );
    }) || accounts[0];

    // Extract IPO Name
    let ipoName = 'Tata Capital IPO';
    if (normalized.includes('waaree')) ipoName = 'Waaree Energies IPO';
    else if (normalized.includes('swiggy')) ipoName = 'Swiggy IPO';
    else if (normalized.includes('ntpc')) ipoName = 'NTPC Green Energy IPO';
    else if (normalized.includes('tata')) ipoName = 'Tata Capital IPO';
    else if (normalized.includes('hyundai')) ipoName = 'Hyundai Motor India IPO';

    return {
      intent: 'apply_ipo',
      rawTranscript: transcript,
      confirmationMessage: `I understood: Applied ${ipoName}, ${matchedAccount.nickname}, ${formatRupees(amount, 'rs')}. Confirm?`,
      payload: {
        ipoName,
        accountId: matchedAccount.id,
        accountNickname: matchedAccount.nickname,
        amount,
        status: 'applied'
      }
    };
  }

  // Fallback: generic recognition
  return {
    intent: 'unknown',
    rawTranscript: transcript,
    confirmationMessage: `I heard: "${transcript}". Try saying: "Applied Tata IPO from Mom's Groww for 15000" or "How much money is blocked right now?"`
  };
}

