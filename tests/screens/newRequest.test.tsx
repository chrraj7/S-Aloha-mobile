import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import NewRequestScreen from '../../app/request/new';
import { api } from '../../src/api';

// The screen is rendered for real; only the network, the stored session and the router are replaced.
const mockRouter = { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('../../src/session', () => ({ clearToken: jest.fn(async () => {}) }));
jest.mock('../../src/api', () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number, message: string) { super(message); this.status = status; }
  }
  return { ApiError, api: { requestCatalog: jest.fn(), perimeters: jest.fn(), createRequest: jest.fn(), directory: jest.fn() } };
});

const client = api as jest.Mocked<typeof api>;
const LAPTOP = { id: 3, name: 'Laptop', description: 'A standard laptop.', requiresApproval: true, targetHours: 16 };
const BADGE = { id: 4, name: 'Access badge', requiresApproval: false };

beforeEach(() => {
  jest.clearAllMocks();
  client.requestCatalog.mockResolvedValue([LAPTOP, BADGE] as never);
  client.perimeters.mockResolvedValue([{ id: 1, name: 'Organisation' }] as never);
  client.createRequest.mockResolvedValue({ id: 77 } as never);
});

async function shown() {
  await render(<NewRequestScreen />);
  await screen.findByText('Laptop');
}

describe('New service request', () => {
  it('a free request needs the requested item and a title, and sends nothing without them', async () => {
    await shown();
    await fireEvent.press(screen.getByText('Submit'));
    expect(await screen.findByText('Say what you need, or choose a model of the catalogue.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Requested item'), 'A second screen');
    await fireEvent.press(screen.getByText('Submit'));
    expect(await screen.findByText('Give the request a title.')).toBeTruthy();
    expect(client.createRequest).not.toHaveBeenCalled();
  });

  it('a model of the catalogue replaces the requested item, makes the title optional and says how it is approved', async () => {
    await shown();
    expect(screen.getByLabelText('Requested item')).toBeTruthy();
    await fireEvent.press(screen.getByText('Laptop'));
    expect(screen.queryByLabelText('Requested item')).toBeNull();
    expect(screen.getByText('Title (optional)')).toBeTruthy();
    expect(screen.getByText('A standard laptop.')).toBeTruthy();
    expect(screen.getByText("Needs a manager's approval · due within 16 service hours once approved")).toBeTruthy();

    await fireEvent.press(screen.getByText('Submit'));
    await waitFor(() => expect(client.createRequest).toHaveBeenCalledTimes(1));
    const [form, item] = client.createRequest.mock.calls[0]!;
    expect(form).toMatchObject({ catalogItemId: 3, title: '', requestedItem: '' });
    expect(item).toEqual(LAPTOP);
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith(
      { pathname: '/records/[practice]/[id]', params: { practice: 'requests', id: '77' } }));
  });

  it('a model approved at once says so, and "Something else" returns to the free request', async () => {
    await shown();
    await fireEvent.press(screen.getByText('Access badge'));
    expect(screen.getByText('Approved at once')).toBeTruthy();
    await fireEvent.press(screen.getByText('Something else'));
    expect(screen.getByLabelText('Requested item')).toBeTruthy();
    expect(screen.queryByText('Approved at once')).toBeNull();
  });

  it('sends a free request as entered, for the user who submits it', async () => {
    await shown();
    await fireEvent.changeText(screen.getByLabelText('Requested item'), 'A second screen');
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Second screen for the accounting desk');
    await fireEvent.changeText(screen.getByLabelText('Details'), 'Before the closing of the year');
    await fireEvent.press(screen.getByText('Submit'));
    await waitFor(() => expect(client.createRequest).toHaveBeenCalled());
    const [form, item] = client.createRequest.mock.calls[0]!;
    expect(form).toMatchObject({
      catalogItemId: null, requestedItem: 'A second screen', title: 'Second screen for the accounting desk',
      description: 'Before the closing of the year', requestedFor: null,
    });
    expect(item).toBeNull();
  });

  it('a catalogue that cannot be read leaves the free request, without the choice of a model', async () => {
    client.requestCatalog.mockRejectedValue(new Error('offline'));
    await render(<NewRequestScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Requested item'), 'A licence');
    expect(screen.queryByText('Something else')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Title'), 'Licence for the drawing tool');
    await fireEvent.press(screen.getByText('Submit'));
    await waitFor(() => expect(client.createRequest).toHaveBeenCalled());
  });

  it('asks for the perimeter when the account has several', async () => {
    client.perimeters.mockResolvedValue([{ id: 1, name: 'Head office' }, { id: 2, name: 'Plant' }] as never);
    await render(<NewRequestScreen />);
    await screen.findByText('Plant');
    await fireEvent.press(screen.getByText('Laptop'));
    await fireEvent.press(screen.getByText('Submit'));
    expect(await screen.findByText('Choose the perimeter of the request.')).toBeTruthy();
    expect(client.createRequest).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Plant'));
    await fireEvent.press(screen.getByText('Submit'));
    await waitFor(() => expect(client.createRequest).toHaveBeenCalled());
    expect(client.createRequest.mock.calls[0]![0]).toMatchObject({ perimeterId: 2 });
  });

  it('shows the refusal of the API under the form', async () => {
    client.createRequest.mockRejectedValueOnce(new Error('This model is no longer offered.'));
    await shown();
    await fireEvent.press(screen.getByText('Laptop'));
    await fireEvent.press(screen.getByText('Submit'));
    expect(await screen.findByText('This model is no longer offered.')).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('"Cancel" goes back without sending anything', async () => {
    await shown();
    await fireEvent.press(screen.getByText('Cancel'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(client.createRequest).not.toHaveBeenCalled();
  });
});
