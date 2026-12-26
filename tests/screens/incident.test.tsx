import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import IncidentScreen from '../../app/incident/[id]';
import { api, type Incident } from '../../src/api';

// The screen is rendered for real, with its actions, its comments and its sections. Only the network
// (the API client), the stored session, the list of recent records and the router are replaced.
const mockRouter = { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn(), push: jest.fn(), dismissTo: jest.fn() };
const mockParams = { id: '42' };
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react') as typeof import('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    // The screen is in front as soon as it is shown.
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('../../src/session', () => ({ clearToken: jest.fn(async () => {}) }));
jest.mock('../../src/recentStore', () => ({ noteViewed: jest.fn(), isPinned: jest.fn(() => false), togglePinned: jest.fn(() => true) }));
jest.mock('../../src/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  }
  return {
    ApiError,
    api: {
      organisation: jest.fn(), incident: jest.fn(), me: jest.fn(), incidentTransitions: jest.fn(), comments: jest.fn(),
      updateIncident: jest.fn(), addComment: jest.fn(), removeComment: jest.fn(),
      links: jest.fn(), incidentFamily: jest.fn(), similar: jest.fn(), history: jest.fn(), directory: jest.fn(),
    },
  };
});

const client = api as jest.Mocked<typeof api>;
const { ApiError } = jest.requireMock('../../src/api') as { ApiError: new (status: number, message: string) => Error };

const AGENT = { username: 'demo.agent', displayName: 'Demo Agent', role: 'Agent' };
const NEW: Incident = {
  id: 42, reference: 'INC-000042', title: 'Mail server down', description: 'Nobody receives mail since 9 am',
  status: 'Nouveau', priority: 'P2', impact: 'Moyen', urgency: 'Élevée', affectedService: 'Messaging',
  createdBy: 'demo.user', createdByDisplayName: 'Demo User', createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z',
};
const IN_PROGRESS: Incident = { ...NEW, status: 'En cours', ownerType: 'User', ownerId: 'demo.agent', ownerDisplayName: 'Demo Agent' };
const RESOLVED: Incident = { ...IN_PROGRESS, status: 'Résolu', resolution: 'Queue restarted', resolutionCode: 'Correctif appliqué' };
const comment = (id: number, author: string, body: string, visibility = 'Public') =>
  ({ id, author, authorDisplayName: author, body, visibility, createdAt: '2026-12-01T10:00:00Z' });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.id = '42';
  client.organisation.mockResolvedValue(null as never);
  client.me.mockResolvedValue(AGENT as never);
  client.incident.mockResolvedValue(NEW as never);
  client.incidentTransitions.mockRejectedValue(new Error('not in this version'));
  client.comments.mockResolvedValue({ comments: [], canWriteNotes: false } as never);
  client.links.mockResolvedValue([] as never);
  client.incidentFamily.mockResolvedValue({ parent: null, children: [] } as never);
  client.history.mockResolvedValue([] as never);
});

/** The incident once it is loaded, with its comments. */
async function shown(incident: Incident = NEW) {
  client.incident.mockResolvedValue(incident as never);
  await render(<IncidentScreen />);
  await screen.findByText('INC-000042');
  await waitFor(() => expect(client.comments).toHaveBeenCalled());
}

/** The changes the screen asked for, applied to the incident as the API would read it again. */
const sentChanges = (current: Incident, call = 0) => client.updateIncident.mock.calls[call]![1](current);

describe('An incident', () => {
  it('shows what the incident holds, and no label for what it does not hold', async () => {
    await shown();
    expect(screen.getByText('Mail server down')).toBeTruthy();
    expect(screen.getByText('Nobody receives mail since 9 am')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText('P2')).toBeTruthy();
    expect(screen.getByText('Unassigned')).toBeTruthy();
    expect(screen.getByText('Demo User')).toBeTruthy();
    expect(screen.getByText('Messaging')).toBeTruthy();
    expect(screen.queryByText('Category')).toBeNull();
    expect(screen.queryByText('Major')).toBeNull();
    expect(screen.queryByText('RESOLUTION')).toBeNull();
    expect(screen.getByText('No comments.')).toBeTruthy();
  });

  it('refuses an identifier that is not one, without asking the API', async () => {
    mockParams.id = 'abc';
    await render(<IncidentScreen />);
    expect(await screen.findByText('Unknown incident.')).toBeTruthy();
    expect(client.incident).not.toHaveBeenCalled();
  });

  it('shows why the incident cannot be read, and reads it again on request', async () => {
    client.incident.mockRejectedValueOnce(new Error('The server does not answer.'));
    await render(<IncidentScreen />);
    expect(await screen.findByText('The server does not answer.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Mail server down')).toBeTruthy();
  });

  it('an expired session returns to sign-in instead of showing an error', async () => {
    client.incident.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    await render(<IncidentScreen />);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Unauthorized')).toBeNull();
  });

  it('stays readable when only its comments fail, and then offers no comment form', async () => {
    client.comments.mockRejectedValue(new Error('Comments are unavailable.'));
    await shown();
    expect(await screen.findByText('Comments are unavailable.')).toBeTruthy();
    expect(screen.getByText('Mail server down')).toBeTruthy();
    expect(screen.queryByLabelText('New comment')).toBeNull();
  });
});

describe('The actions of an incident', () => {
  it('taking a new incident assigns it to the user and starts it, then shows the saved incident', async () => {
    client.updateIncident.mockResolvedValue(IN_PROGRESS as never);
    await shown();
    await fireEvent.press(screen.getByText('Take it'));
    await waitFor(() => expect(client.updateIncident).toHaveBeenCalledTimes(1));
    expect(client.updateIncident.mock.calls[0]![0]).toBe(42);
    expect(sentChanges(NEW)).toEqual({ ownerType: 'User', ownerId: 'demo.agent', ownerDisplayName: 'Demo Agent', status: 'En cours' });
    expect(await screen.findByText('In progress')).toBeTruthy();
    expect(screen.queryByText('Take it')).toBeNull();
    expect(screen.queryByText('Unassigned')).toBeNull();
  });

  it('resolving asks for the resolution and its code before anything is sent', async () => {
    client.updateIncident.mockResolvedValue(RESOLVED as never);
    await shown(IN_PROGRESS);
    await fireEvent.press(screen.getByText('Resolve'));
    const confirm = () => screen.getAllByText('Resolve').at(-1)!;

    await fireEvent.press(confirm());
    expect(await screen.findByText('Describe the resolution.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Resolution'), '  Queue restarted  ');
    expect(screen.queryByText('Describe the resolution.')).toBeNull();
    await fireEvent.press(confirm());
    expect(await screen.findByText('Choose a resolution code.')).toBeTruthy();
    expect(client.updateIncident).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Fix applied'));
    await fireEvent.press(confirm());
    await waitFor(() => expect(client.updateIncident).toHaveBeenCalledTimes(1));
    expect(sentChanges(IN_PROGRESS)).toEqual({ status: 'Résolu', resolution: 'Queue restarted', resolutionCode: 'Correctif appliqué' });
    expect(await screen.findByText('Resolved')).toBeTruthy();
    expect(screen.getByText('RESOLUTION')).toBeTruthy();
    expect(screen.queryByLabelText('Resolution')).toBeNull();
  });

  it('putting on hold asks why, and sends the reason as the API names it', async () => {
    client.updateIncident.mockResolvedValue({ ...IN_PROGRESS, status: 'En attente', onHoldReason: 'Attente fournisseur' } as never);
    await shown(IN_PROGRESS);
    await fireEvent.press(screen.getByText('Put on hold'));
    await fireEvent.press(screen.getAllByText('Put on hold').at(-1)!);
    expect(await screen.findByText('Choose why the incident is waiting.')).toBeTruthy();
    expect(client.updateIncident).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Awaiting supplier'));
    await fireEvent.press(screen.getAllByText('Put on hold').at(-1)!);
    await waitFor(() => expect(client.updateIncident).toHaveBeenCalledTimes(1));
    expect(sentChanges(IN_PROGRESS)).toEqual({ status: 'En attente', onHoldReason: 'Attente fournisseur' });
    expect(await screen.findByText('Resume')).toBeTruthy();
    expect(screen.getByText('Awaiting supplier')).toBeTruthy();
  });

  it('cancelling a form sends nothing', async () => {
    await shown(IN_PROGRESS);
    await fireEvent.press(screen.getByText('Resolve'));
    await fireEvent.changeText(screen.getByLabelText('Resolution'), 'Queue restarted');
    await fireEvent.press(screen.getByText('Cancel'));
    expect(screen.queryByLabelText('Resolution')).toBeNull();
    expect(client.updateIncident).not.toHaveBeenCalled();
  });

  it('shows the refusal of the API under the actions, and leaves the incident as it was', async () => {
    client.updateIncident.mockRejectedValue(new Error('The incident belongs to another perimeter.'));
    await shown();
    await fireEvent.press(screen.getByText('Take it'));
    expect(await screen.findByText('The incident belongs to another perimeter.')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.getByText('Take it')).toBeTruthy();
  });

  it('an expired session during an action returns to sign-in', async () => {
    client.updateIncident.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    await shown();
    await fireEvent.press(screen.getByText('Take it'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Unauthorized')).toBeNull();
  });

  it('offers closing and the major mark to a manager, not to a user', async () => {
    client.me.mockResolvedValue({ username: 'demo.user', displayName: 'Demo User', role: 'User' } as never);
    await shown(RESOLVED);
    expect(screen.getByText('Reopen')).toBeTruthy();
    expect(screen.queryByText('Close')).toBeNull();

    await screen.unmount();
    client.me.mockResolvedValue({ username: 'demo.manager', displayName: 'Demo Manager', role: 'Manager' } as never);
    client.updateIncident.mockResolvedValue({ ...RESOLVED, status: 'Clos' } as never);
    await shown(RESOLVED);
    await fireEvent.press(await screen.findByText('Close'));
    await waitFor(() => expect(client.updateIncident).toHaveBeenCalledTimes(1));
    expect(sentChanges(RESOLVED)).toEqual({ status: 'Clos' });
    expect(await screen.findByText('Closed')).toBeTruthy();

    await screen.unmount();
    await shown(IN_PROGRESS);
    expect(await screen.findByText('Declare major')).toBeTruthy();
    await screen.unmount();
    client.me.mockResolvedValue({ username: 'demo.user', displayName: 'Demo User', role: 'User' } as never);
    await shown(IN_PROGRESS);
    expect(screen.queryByText('Declare major')).toBeNull();
  });

  it('declaring an incident major warns first, and sends only once confirmed', async () => {
    client.me.mockResolvedValue({ username: 'demo.manager', displayName: 'Demo Manager', role: 'Manager' } as never);
    client.updateIncident.mockResolvedValue({ ...IN_PROGRESS, isMajor: true, priority: 'P1' } as never);
    await shown(IN_PROGRESS);
    await fireEvent.press(await screen.findByText('Declare major'));
    expect(screen.getByText(/A major incident is P1/)).toBeTruthy();
    expect(client.updateIncident).not.toHaveBeenCalled();

    await fireEvent.press(screen.getAllByText('Declare major').at(-1)!);
    await waitFor(() => expect(client.updateIncident).toHaveBeenCalledTimes(1));
    expect(sentChanges(IN_PROGRESS)).toEqual({ isMajor: true });
    expect(await screen.findByText('Major')).toBeTruthy();
    expect(screen.getByText('No longer major')).toBeTruthy();
  });

  it('offers editing a closed incident to a manager only', async () => {
    const closed = { ...RESOLVED, status: 'Clos' };
    client.me.mockResolvedValue({ username: 'demo.user', displayName: 'Demo User', role: 'User' } as never);
    await shown(closed);
    expect(screen.queryByLabelText('Edit the incident')).toBeNull();

    await screen.unmount();
    client.me.mockResolvedValue({ username: 'demo.manager', displayName: 'Demo Manager', role: 'Manager' } as never);
    await shown(closed);
    await fireEvent.press(await screen.findByLabelText('Edit the incident'));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/incident/edit/[id]', params: { id: '42' } });
  });
});

describe('The comments of an incident', () => {
  it('sends a public comment, trimmed, and adds it to the thread', async () => {
    client.comments.mockResolvedValue({ comments: [comment(1, 'demo.user', 'Still down')], canWriteNotes: false } as never);
    client.addComment.mockResolvedValue(comment(2, 'demo.agent', 'Looking into it') as never);
    await shown();
    expect(await screen.findByText('COMMENTS (1)')).toBeTruthy();
    expect(screen.queryByText('Work note')).toBeNull();

    await fireEvent.press(screen.getByText('Send'));
    expect(client.addComment).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText('New comment'), '  Looking into it  ');
    await fireEvent.press(screen.getByText('Send'));
    await waitFor(() => expect(client.addComment).toHaveBeenCalledWith(42, 'Looking into it', false));
    expect(await screen.findByText('COMMENTS (2)')).toBeTruthy();
    expect(screen.getByText('Looking into it')).toBeTruthy();
    expect(screen.getByLabelText('New comment').props.value).toBe('');
  });

  it('offers the work note to those who may write one, and says who reads it', async () => {
    client.comments.mockResolvedValue({ comments: [], canWriteNotes: true } as never);
    client.addComment.mockResolvedValue(comment(3, 'demo.agent', 'Supplier called', 'Note') as never);
    await shown();
    expect(await screen.findByText(/its requester included/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Work note'));
    expect(screen.getByText(/not by its requester/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('New comment'), 'Supplier called');
    await fireEvent.press(screen.getByText('Send'));
    await waitFor(() => expect(client.addComment).toHaveBeenCalledWith(42, 'Supplier called', true));
  });

  it('keeps the text when the API refuses the comment', async () => {
    client.addComment.mockRejectedValue(new Error('The incident is closed.'));
    await shown();
    await fireEvent.changeText(screen.getByLabelText('New comment'), 'One more thing');
    await fireEvent.press(screen.getByText('Send'));
    expect(await screen.findByText('The incident is closed.')).toBeTruthy();
    expect(screen.getByLabelText('New comment').props.value).toBe('One more thing');
    expect(screen.getByText('No comments.')).toBeTruthy();
  });

  it('lets the author remove their own comment, not the comment of someone else', async () => {
    client.comments.mockResolvedValue({ comments: [comment(1, 'demo.user', 'Still down'), comment(2, 'Demo.Agent', 'Looking into it')], canWriteNotes: false } as never);
    await shown();
    await screen.findByText('Looking into it');
    expect(screen.getAllByLabelText('Remove this comment')).toHaveLength(1);
  });
});
