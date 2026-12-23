function isAuth(req, res, next) {
  if (!req.session.isAuth) {
    return res.redirect("/auth/giris?url=" + encodeURIComponent(req.originalUrl));
  }
  return next();
}

module.exports = isAuth;
