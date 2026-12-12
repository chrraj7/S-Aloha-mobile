import { useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { api, type SessionUser } from '../../src/api';
import { IncidentForm } from '../../src/incidentForm';
import { EMPTY_INCIDENT } from '../../src/incidentUpdate';

/** Reports an incident. The API sets its reference, status, priority and due times, and checks every value. */
export default function NewIncidentScreen() {
  const router = useRouter();
  // Who reports: a manager may declare the incident major at once. Unknown, the choice is not offered.
  const [me, setMe] = useState<SessionUser | null>(null);
  useEffect(() => { api.me().then(setMe, () => {}); }, []);
  return (
    <IncidentForm
      backLabel="Incidents" choosePerimeter heading="Report an incident" initial={EMPTY_INCIDENT} offerMajor={!!me && me.role !== 'User'} submitLabel="Report"
      onSubmit={async (form) => {
        const created = await api.createIncident(form);
        // The new incident takes the place of the form: "back" returns to the register.
        router.replace({ pathname: '/incident/[id]', params: { id: String(created.id) } });
      }}
    />
  );
}
