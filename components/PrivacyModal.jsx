import React from 'react';

import LegalPolicyModal from './LegalPolicyModal';

export default function PrivacyModal({ visible, onClose, url }) {
  return (
    <LegalPolicyModal
      visible={visible}
      onClose={onClose}
      title="Privacy Policy"
      url={url}
      cacheKey="POLICY_PRIVACY"
    />
  );
}
