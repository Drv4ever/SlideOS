import Presentation from "../../models/presentation.js";

export const createPresentation = async (req, res) => {
  try {
    const { title, prompt, theme, slidesCount, content } = req.body;
    if (!content) {
      return res
        .status(400)
        .json({ success: false, message: "content is required" });
    }

    const newPresentation = new Presentation({
      userId: req.user?.id || null,
      title: title || "Untitled Presentation",
      prompt,
      theme,
      slidesCount,
      content,
    });

    const savedPresentation = await newPresentation.save();
    return res.status(201).json({ success: true, data: savedPresentation });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyPresentations = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(200).json({ success: true, data: [] });
    }

    const userPresentations = await Presentation.find({ userId: req.user.id })
      .select("title theme slidesCount updatedAt")
      .sort({ updatedAt: -1 });

    return res.status(200).json({ success: true, data: userPresentations });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const getMyPresentationById = async (req, res) => {
  try {
    const currentPresentation = await Presentation.findById(req.params.id);
    if (!currentPresentation) {
      return res
        .status(404)
        .json({ success: false, message: "Presentation not found" });
    }

    // If deck is owned by a registered user, only the owner can access it
    if (
      currentPresentation.userId &&
      (!req.user || currentPresentation.userId.toString() !== req.user.id)
    ) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    return res.status(200).json({ success: true, data: currentPresentation });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const updatePresentation = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, theme, slidesCount, isPublic, copilotThreads } = req.body;

    const presentation = await Presentation.findById(id);
    if (!presentation) {
      return res
        .status(404)
        .json({ success: false, message: "Presentation not found" });
    }

    // If deck is owned by someone else, reject
    if (
      presentation.userId &&
      (!req.user || presentation.userId.toString() !== req.user.id)
    ) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    // If guest presentation is being updated while authenticated, claim ownership
    if (!presentation.userId && req.user?.id) {
      presentation.userId = req.user.id;
    }

    if (title) presentation.title = title;
    if (content) presentation.content = content;
    if (theme) presentation.theme = theme;
    if (typeof slidesCount === "number") presentation.slidesCount = slidesCount;
    if (typeof isPublic === "boolean") presentation.isPublic = isPublic;
    if (Array.isArray(copilotThreads)) {
      presentation.copilotThreads = copilotThreads.slice(0, 12).map((thread) => ({
        id: String(thread?.id || "default"),
        title: String(thread?.title || "Chat").slice(0, 80),
        updatedAt: thread?.updatedAt || new Date().toISOString(),
        messages: Array.isArray(thread?.messages) ? thread.messages.slice(-50) : [],
      }));
      presentation.markModified("copilotThreads");
    }
    if (content) presentation.markModified("content");

    const updatedDoc = await presentation.save();
    return res.status(200).json({ success: true, data: updatedDoc });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Public share endpoint: returns the deck WITHOUT any owner identity so it can
// be served to anyone with the link. Only works when the owner has enabled
// sharing (isPublic: true).
export const getPublicPresentationById = async (req, res) => {
  try {
    const presentation = await Presentation.findById(req.params.id).select(
      "title theme slidesCount content isPublic updatedAt"
    );
    if (!presentation) {
      return res
        .status(404)
        .json({ success: false, message: "Presentation not found" });
    }
    if (!presentation.isPublic) {
      return res
        .status(403)
        .json({ success: false, message: "This presentation is not shared publicly." });
    }

    return res.status(200).json({
      success: true,
      data: {
        _id: presentation._id,
        title: presentation.title,
        theme: presentation.theme,
        slidesCount: presentation.slidesCount,
        content: presentation.content,
        updatedAt: presentation.updatedAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

export const deletePresentation = async (req, res) => {
  try {
    const { id } = req.params;

    const presentation = await Presentation.findById(id);
    if (!presentation) {
      return res
        .status(404)
        .json({ success: false, message: "Presentation not found" });
    }

    if (
      presentation.userId &&
      (!req.user || presentation.userId.toString() !== req.user.id)
    ) {
      return res.status(403).json({ success: false, message: "Not authorized" });
    }

    await presentation.deleteOne();
    
    return res.status(200).json({
      success: true,
      message: "Presentation deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Claim guest presentations when user logs in with Google
export const claimGuestPresentations = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ success: false, message: "Authentication required to claim decks" });
    }
    const { ids } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(200).json({ success: true, count: 0 });
    }

    const result = await Presentation.updateMany(
      { _id: { $in: ids }, userId: null },
      { $set: { userId: req.user.id } }
    );

    return res.status(200).json({
      success: true,
      claimedCount: result.modifiedCount,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
