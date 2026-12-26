import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import NewIncidentScreen from '../../app/incident/new';
import { api } from '../../src/api';

// The screen is rendered for real: its form, its choices and its rules. Only the network (the API
// client), the stored session and the router are replaced.
const mockRouter = { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('../../src/session', () => ({ clearToken: jest.fn(async () => {}) }));
jest.mock('../../src/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  }
  return {
    ApiError,
    api: {
      me: jest.fn(), perimeters: jest.fn(), incidentCategories: jest.fn(), services: jest.fn(),
      createIncident: jest.fn(), directory: jest.fn(),
    },
  };
});

const client = api as jest.Mocked<typeof api>;
const { ApiError } = jest.requireMock('../../src/api') as { ApiError: new (status: number, message: string) => Error };

beforeEach(() => {
  jest.clearAllMocks();
  client.me.mockResolvedValue({ username: 'demo.user', role: 'User' } as never);
  client.perimeters.mockResolvedValue([{ id: 1, name: 'Organisation' }] as never);
  client.incidentCategories.mockResolvedValue(['Network', 'Workstation']);
  client.services.mockResolvedValue([{ id: 7, title: 'Messaging' }] as never);
  client.createIncident.mockResolvedValue({ id: 42 } as never);
});

/** The form once its choices are loaded. */
async function shown() {
  await render(<NewIncidentScreen />);
  await screen.findByText('Messaging');
}

describe('Report an incident', () => {
  it('refuses an incident without a title, and sends nothing', async () => {
    await shown();
    await fireEvent.press(screen.getByText('Report'));
    expect(await screen.findByText('Give the incident a title.')).toBeTruthy();
    expect(client.createIncident).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('sends what was entered and chosen, then shows the new incident in place of the form', async () => {
    await shown();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Mail server down');
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Nobody receives mail since 9 am');
    await fireEvent.press(screen.getByText('Messaging'));
    await fireEvent.press(screen.getByText('Network'));
    await fireEvent.press(screen.getByText('Security incident (cyber)'));
    await fireEvent.press(screen.getByText('Report'));

    await waitFor(() => expect(client.createIncident).toHaveBeenCalledTimes(1));
    expect(client.createIncident.mock.calls[0]![0]).toMatchObject({
      title: 'Mail server down', description: 'Nobody receives mail since 9 am',
      impact: 'Moyen', urgency: 'Moyenne', serviceId: 7, category: 'Network', isSecurity: true, isMajor: false,
    });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/incident/[id]', params: { id: '42' } }));
  });

  it('pressing a chosen service again clears it', async () => {
    await shown();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Printer');
    await fireEvent.press(screen.getByText('Messaging'));
    await fireEvent.press(screen.getByText('Messaging'));
    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(client.createIncident).toHaveBeenCalled());
    expect(client.createIncident.mock.calls[0]![0]).toMatchObject({ serviceId: null });
  });

  it('offers "major" to a manager only', async () => {
    await shown();
    expect(screen.queryByText('Declare it major')).toBeNull();

    await screen.unmount();
    client.me.mockResolvedValue({ username: 'demo.manager', role: 'Manager' } as never);
    await render(<NewIncidentScreen />);
    await fireEvent.press(await screen.findByText('Declare it major'));
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Site unreachable');
    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(client.createIncident).toHaveBeenCalled());
    expect(client.createIncident.mock.calls[0]![0]).toMatchObject({ isMajor: true });
  });

  it('asks for the perimeter when the account has several, not when it has one', async () => {
    await shown();
    expect(screen.queryByText('Perimeter')).toBeNull();

    await screen.unmount();
    client.perimeters.mockResolvedValue([{ id: 1, name: 'Head office' }, { id: 2, name: 'Plant' }] as never);
    await render(<NewIncidentScreen />);
    await screen.findByText('Plant');
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Badge reader');
    await fireEvent.press(screen.getByText('Report'));
    expect(await screen.findByText('Choose the perimeter of the incident.')).toBeTruthy();
    expect(client.createIncident).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Plant'));
    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(client.createIncident).toHaveBeenCalled());
    expect(client.createIncident.mock.calls[0]![0]).toMatchObject({ perimeterId: 2 });
  });

  it('shows the refusal of the API under the form, and lets the user try again', async () => {
    client.createIncident.mockRejectedValueOnce(new Error('The service is retired.'));
    await shown();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Old application');
    await fireEvent.press(screen.getByText('Report'));
    expect(await screen.findByText('The service is retired.')).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/incident/[id]', params: { id: '42' } }));
  });

  it('an expired session returns to sign-in instead of showing an error', async () => {
    client.createIncident.mockRejectedValueOnce(new ApiError(401, 'Unauthorized'));
    await shown();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Screen frozen');
    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/login'));
    expect(screen.queryByText('Unauthorized')).toBeNull();
  });

  it('still lets the incident be reported when the choices cannot be read', async () => {
    client.services.mockRejectedValue(new Error('offline'));
    client.incidentCategories.mockRejectedValue(new Error('offline'));
    client.perimeters.mockRejectedValue(new Error('offline'));
    await render(<NewIncidentScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Title'), 'No network');
    await fireEvent.press(screen.getByText('Report'));
    await waitFor(() => expect(client.createIncident).toHaveBeenCalled());
    expect(screen.queryByText('Service')).toBeNull();
    expect(screen.queryByText('Category')).toBeNull();
  });
});
