import { useRouter } from 'expo-router';
import { api } from '../../src/api';
import { IncidentForm } from '../../src/incidentForm';
import { EMPTY_INCIDENT } from '../../src/incidentUpdate';

/** Reports an incident. The API sets its reference, status, priority and due times, and checks every value. */
export default function NewIncidentScreen() {
  const router = useRouter();
  return (
    <IncidentForm
      backLabel="Incidents" choosePerimeter heading="Report an incident" initial={EMPTY_INCIDENT} submitLabel="Report"
      onSubmit={async (form) => {
        const created = await api.createIncident(form);
        // The new incident takes the place of the form: "back" returns to the register.
        router.replace({ pathname: '/incident/[id]', params: { id: String(created.id) } });
      }}
    />
  );
}
