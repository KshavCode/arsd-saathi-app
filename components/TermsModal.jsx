import React from 'react';

import LegalPolicyModal from './LegalPolicyModal';

export default function TermsModal({ visible, onClose, url }) {
  return (
    <LegalPolicyModal
      visible={visible}
      onClose={onClose}
      title="Terms & Conditions"
      url={url}
      cacheKey="POLICY_TERMS"
    />
  );
}
