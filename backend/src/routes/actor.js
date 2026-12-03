function getActorId(req) {
  const headerId = req.get('x-user-id');
  if (typeof headerId === 'string' && headerId.trim() !== '') {
    return headerId.trim();
  }
  if (req.body && typeof req.body.actorId === 'string' && req.body.actorId.trim() !== '') {
    return req.body.actorId.trim();
  }
  return undefined;
}

module.exports = { getActorId };

