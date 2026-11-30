import React from 'react';
import { DEPLOY_LEAD_FORM } from '../../data/serviceForms';
import { LiveFormPage } from './LiveFormPage';

export const DeployLeadPage: React.FC = () => (
  <LiveFormPage
    eyebrow="Rapid field supervision dispatch"
    title="Deploy On-Field Lead"
    intro="Certified logistics supervisors, dock inspectors and GST checkpoint coordinators, sent to your facility or loading dock."
    def={DEPLOY_LEAD_FORM}
  />
);
