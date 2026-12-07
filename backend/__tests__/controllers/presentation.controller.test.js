import {
  getPublicPresentationById,
  updatePresentation,
  claimGuestPresentations,
} from "../../src/controllers/presentation.controller.js";

jest.mock("../../models/presentation.js", () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    updateMany: jest.fn(),
  },
}));

import Presentation from "../../models/presentation.js";

describe("presentation controller — sharing & guest mode", () => {
  let mockReq;
  let mockRes;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
  });

  describe("getPublicPresentationById", () => {
    const mockFindById = (doc) => {
      Presentation.findById.mockReturnValue({
        select: jest.fn().mockResolvedValue(doc),
      });
    };

    test("returns 404 when the presentation does not exist", async () => {
      mockReq = { params: { id: "nonexistent" } };
      mockFindById(null);

      await getPublicPresentationById(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ message: "Presentation not found" })
      );
    });

    test("returns 403 when the presentation is not public", async () => {
      mockReq = { params: { id: "deck-1" } };
      mockFindById({
        _id: "deck-1",
        isPublic: false,
      });

      await getPublicPresentationById(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(403);
    });

    test("returns the deck without owner fields when public", async () => {
      const publicDeck = {
        _id: "deck-1",
        title: "Shared Deck",
        theme: "noir",
        slidesCount: 3,
        content: { slides: [{ heading: "Hi", content: [] }] },
        updatedAt: new Date("2026-01-01"),
        isPublic: true,
      };
      mockReq = { params: { id: "deck-1" } };
      mockFindById(publicDeck);

      await getPublicPresentationById(mockReq, mockRes);

      expect(Presentation.findById).toHaveBeenCalledWith("deck-1");
      expect(mockRes.status).toHaveBeenCalledWith(200);
      const data = mockRes.json.mock.calls[0][0].data;
      expect(data.title).toBe("Shared Deck");
      expect(data.content.slides).toHaveLength(1);
      expect(data).not.toHaveProperty("userId");
      expect(data).not.toHaveProperty("copilotThreads");
    });
  });

  describe("updatePresentation", () => {
    test("persists copilotThreads for deck owner", async () => {
      const presentation = {
        _id: "deck-1",
        userId: { toString: () => "user-1" },
        title: "Deck",
        markModified: jest.fn(),
        save: jest.fn().mockResolvedValue({ _id: "deck-1" }),
      };
      Presentation.findById.mockResolvedValue(presentation);

      mockReq = {
        params: { id: "deck-1" },
        body: {
          copilotThreads: [{ id: "t1", title: "Thread 1", messages: [{ role: "user", content: "Hi" }] }],
        },
        user: { id: "user-1" },
      };

      await updatePresentation(mockReq, mockRes);

      expect(presentation.copilotThreads).toHaveLength(1);
      expect(presentation.markModified).toHaveBeenCalledWith("copilotThreads");
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });
    test("persists isPublic when toggling sharing on", async () => {
      const presentation = {
        _id: "deck-1",
        userId: { toString: () => "user-1" },
        title: "Deck",
        save: jest.fn().mockResolvedValue({ _id: "deck-1" }),
      };
      Presentation.findById.mockResolvedValue(presentation);

      mockReq = {
        params: { id: "deck-1" },
        body: { isPublic: true },
        user: { id: "user-1" },
      };

      await updatePresentation(mockReq, mockRes);

      expect(presentation.isPublic).toBe(true);
      expect(presentation.save).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("allows guest deck updating when deck has no owner", async () => {
      const guestDeck = {
        _id: "guest-deck-1",
        userId: null,
        title: "Guest Deck",
        save: jest.fn().mockResolvedValue({ _id: "guest-deck-1" }),
      };
      Presentation.findById.mockResolvedValue(guestDeck);

      mockReq = {
        params: { id: "guest-deck-1" },
        body: { title: "Updated Guest Deck" },
        user: null,
      };

      await updatePresentation(mockReq, mockRes);

      expect(guestDeck.title).toBe("Updated Guest Deck");
      expect(guestDeck.save).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("claims guest deck when authenticated user updates it", async () => {
      const guestDeck = {
        _id: "guest-deck-1",
        userId: null,
        title: "Guest Deck",
        save: jest.fn().mockResolvedValue({ _id: "guest-deck-1" }),
      };
      Presentation.findById.mockResolvedValue(guestDeck);

      mockReq = {
        params: { id: "guest-deck-1" },
        body: { title: "Claimed Deck" },
        user: { id: "user-123" },
      };

      await updatePresentation(mockReq, mockRes);

      expect(guestDeck.userId).toBe("user-123");
      expect(guestDeck.save).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(200);
    });

    test("rejects renaming/sharing someone else's deck", async () => {
      const presentation = {
        _id: "deck-1",
        userId: { toString: () => "other-user" },
        save: jest.fn(),
      };
      Presentation.findById.mockResolvedValue(presentation);

      mockReq = {
        params: { id: "deck-1" },
        body: { isPublic: true },
        user: { id: "user-1" },
      };

      await updatePresentation(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(presentation.save).not.toHaveBeenCalled();
    });
  });

  describe("claimGuestPresentations", () => {
    test("claims guest decks for authenticated user", async () => {
      Presentation.updateMany.mockResolvedValue({ modifiedCount: 2 });
      mockReq = {
        body: { ids: ["deck-1", "deck-2"] },
        user: { id: "user-1" },
      };

      await claimGuestPresentations(mockReq, mockRes);

      expect(Presentation.updateMany).toHaveBeenCalledWith(
        { _id: { $in: ["deck-1", "deck-2"] }, userId: null },
        { $set: { userId: "user-1" } }
      );
      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({ claimedCount: 2 })
      );
    });
  });
});
